export function createConversation(book, root) {
  const host = document.createElement("div");
  host.className = "lb-chat";
  host.innerHTML = `<button class="btn btn-primary chat-launch" aria-expanded="false" aria-controls="chat-panel">Ask the author</button>
    <aside id="chat-panel" hidden aria-label="Book conversation">
      <header><h2>Conversation</h2><button class="chat-clear">Clear</button><button aria-label="Close conversation" class="chat-close">×</button></header>
      <label class="chat-guide">Ask
        <select aria-label="Conversation guide"><option value="author"></option><option value="book">The book</option><option value="expert">Learning Expert</option></select>
      </label>
      <p class="chat-detail"></p>
      <div class="chat-log" role="log" aria-label="Conversation history" tabindex="0"></div>
      <form>
        <p class="chat-context"></p>
        <div class="chat-selection" hidden><span></span><button type="button" aria-label="Remove selected passage">×</button></div>
        <label class="chat-share" hidden><input type="checkbox"> Include my current response in this conversation</label>
        <textarea maxlength="1200" rows="2" required placeholder="Ask a question…" aria-label="Your question"></textarea>
        <p role="status"></p>
        <div class="chat-send"><small>Questions and recent turns go to the publisher’s AI provider.</small><button class="btn btn-primary">Send</button></div>
      </form>
    </aside>`;
  document.body.append(host);
  const get = selector => host.querySelector(selector);
  const launcher = get(".chat-launch"), panel = get("aside"), guide = get("select"),
    log = get(".chat-log"), form = get("form"), question = get("textarea"),
    status = get("[role=status]"), share = get("input"), send = get(".chat-send button");
  const fields = book.session.steps.flatMap(s => s.fields || []);
  const names = {author:book.author,book:"The book",expert:"Learning Expert"};
  guide.options[0].textContent = book.author + " · AI interpretation";
  let field, selection = "", controller;
  const history = [];
  const add = (parent, tag, text) => {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  };
  function describe() {
    get(".chat-detail").textContent = {
      author:"An AI interpretation of the author’s ideas. Modern applications are hypothetical.",
      book:"Explore the published passages across sessions, with PDF page references.",
      expert:"A modern educator’s perspective on applying the ideas."
    }[guide.value];
    if (!log.children.length || log.querySelector(".chat-starters")) {
      log.replaceChildren();
      const starters = add(log,"div","");
      starters.className = "chat-starters";
      add(starters,"h3","Where would you like to begin?");
      const prompts = {
        author:["What principle is at work here?", "How might I apply this idea today?"],
        book:["Which passage best explains this idea?", "Where else does this idea appear?"],
        expert:["Give me a small exercise to try.", "What assumptions should I question?"]
      };
      for (const text of prompts[guide.value]) add(starters,"button",text).onclick = () => {
        question.value = text;
        question.focus();
      };
    }
  }
  guide.onchange = describe;
  describe();
  function toggle(open) {
    panel.hidden = !open;
    launcher.hidden = open;
    launcher.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("lb-chat-open",open);
    (open ? question : launcher).focus({preventScroll:true});
  }
  function select(text) {
    selection = text;
    get(".chat-selection").hidden = !text;
    get(".chat-selection span").textContent = text;
  }
  function highlighted() {
    if (document.activeElement?.id === "lb-notes") return "";
    const range = window.getSelection();
    if (!range?.rangeCount || !root.contains(range.anchorNode) || !root.contains(range.focusNode)) return "";
    return range.toString().trim().slice(0,1000);
  }
  document.addEventListener("selectionchange", () => {
    launcher.textContent = highlighted() ? "Ask about this" : "Ask the author";
  });
  launcher.onmousedown = event => event.preventDefault();
  launcher.onclick = () => {
    if (highlighted()) select(highlighted());
    toggle(true);
  };
  get(".chat-selection button").onclick = () => select("");
  get(".chat-close").onclick = () => toggle(false);
  panel.onkeydown = event => { if (event.key === "Escape") toggle(false); };
  function follow(id) {
    if (field?.id !== id) share.checked = false;
    field = fields.find(f => f.id === id);
    get(".chat-context").textContent = field?.label || book.session.title;
    get(".chat-share").hidden = !field || field.id === "name";
  }
  function removeNotice() {
    log.querySelector(".chat-outage")?.remove();
    send.textContent = "Send";
  }
  function unavailable(source) {
    status.textContent = "The live guide is unavailable. Your question is still here.";
    send.textContent = "Retry";
    const passage = source || book.session.source.document.passages[0];
    if (!passage) return;
    log.querySelector(".chat-starters")?.remove();
    const notice=add(log,"section","");
    notice.className="chat-outage";
    add(notice,"h3","While you wait · From the book");
    add(notice,"blockquote",passage.text);
    add(notice,"small",(passage.session || book.session.title)+" · PDF page "+passage.pdfPage);
    log.scrollTop=notice.offsetTop;
  }
  function clear() {
    removeNotice();
    controller?.abort();
    controller = null;
    history.length = 0;
    log.replaceChildren();
    share.checked = false;
    question.value = status.textContent = "";
    select("");
    send.disabled = false;
    describe();
  }
  get(".chat-clear").onclick = clear;
  form.onsubmit = async event => {
    event.preventDefault();
    const text = question.value.trim(), mode = guide.value;
    if (!text || controller) return;
    const reflection = share.checked && field ? document.getElementById("field-"+field.id)?.value.slice(0,1200) : undefined;
    removeNotice();
    const request = new AbortController();
    controller = request;
    send.disabled = true;
    status.textContent = "Checking the book’s passages…";
    const context = selection;
    const timer = setTimeout(()=>request.abort(),55000);
    try {
      const response = await fetch("/api/living-book-conversation", {
        method:"POST", headers:{"Content-Type":"application/json"}, signal:request.signal,
        body:JSON.stringify({bookId:book.id,version:book.version,sessionId:book.session.id,
          guide:mode,question:text,history:history.slice(-5),selection:context,field:field?.id,reflection})
      });
      const data = await response.json();
      if (controller !== request) return;
      if (response.status>=500) { unavailable(data.sources?.[0]); return; }
      if (!response.ok) { status.textContent = data.error || "Try again shortly."; return; }
      log.querySelector(".chat-starters")?.remove();
      const turn = add(log,"article","");
      add(turn,"p",text).className = "chat-question";
      add(turn,"h3",data.kind==="lesson" ? "Session guide · "+book.session.title : mode === "author" ? names.author+" · AI interpretation" : names[mode]);
      add(turn,"p",data.answer);
      if (data.application) {
        add(turn,"h4",mode==="author" ? "Imagined application" : "Try this today");
        add(turn,"p",data.application);
      }
      for (const source of data.sources) {
        const detail = add(turn,"details","");
        add(detail,"summary",source.session+" · PDF page "+source.pdfPage);
        add(detail,"blockquote",source.text);
      }
      history.push({guide:mode,question:text,answer:[data.answer,data.application].join(" ").trim().slice(0,2400)});
      if (question.value.trim()===text) question.value="";
      share.checked=false;
      select("");
      status.textContent="";
      log.scrollTop = turn.offsetTop;
    } catch {
      if (controller === request) unavailable();
    } finally {
      clearTimeout(timer);
      if (controller === request) {controller=null;send.disabled=false;}
    }
  };
  return {follow,clear};
}
