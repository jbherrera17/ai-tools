// Work on a copy of the draft. Only Apply changes the draft preview.
export async function editCover(source, apply) {
  const image = new Image();
  image.src = source;
  await image.decode();
  const dialog = document.createElement("dialog");
  dialog.className = "cover-crop";
  dialog.setAttribute("aria-labelledby", "crop-title");
  dialog.innerHTML = `
    <h2 id="crop-title">Edit cover</h2>
    <div class="crop-layout">
      <canvas width="640" height="960" aria-label="Portrait cover preview"></canvas>
      <div>
        <button class="btn btn-secondary" id="crop-rotate">Rotate 90°</button>
        <label>Zoom <output></output><input type="range" min="100" max="400" value="100"></label>
        <label>Horizontal position<input type="range" min="-100" max="100" value="0"></label>
        <label>Vertical position<input type="range" min="-100" max="100" value="0"></label>
        <button class="btn btn-secondary" id="crop-reset">Reset edits</button>
      </div>
    </div>
    <p role="status">Save the draft after applying your changes.</p>
    <footer><button class="btn btn-secondary" id="crop-cancel">Cancel</button>
    <button class="btn btn-primary" id="crop-apply">Apply crop</button></footer>`;
  const find = selector => dialog.querySelector(selector);
  const canvas = find("canvas"), ctx = canvas.getContext("2d");
  const [zoom, x, y] = dialog.querySelectorAll("input");
  let turns = 0;
  function draw() {
    const w = turns % 2 ? image.height : image.width;
    const h = turns % 2 ? image.width : image.height;
    const scale = Math.max(canvas.width / w, canvas.height / h) * zoom.value / 100;
    const extraX = Math.max(0, w * scale - canvas.width);
    const extraY = Math.max(0, h * scale - canvas.height);
    x.disabled = extraX < 0.01;
    y.disabled = extraY < 0.01;
    find("output").value = zoom.value + "%";
    ctx.save();
    ctx.translate(canvas.width / 2 + extraX * x.value / 200, canvas.height / 2 + extraY * y.value / 200);
    ctx.rotate(turns * Math.PI / 2);
    ctx.scale(scale, scale);
    ctx.drawImage(image, -image.width / 2, -image.height / 2);
    ctx.restore();
  }
  dialog.oninput = draw;
  find("#crop-rotate").onclick = () => { turns = (turns + 1) % 4; draw(); };
  find("#crop-reset").onclick = () => {
    turns = 0;
    zoom.value = 100;
    x.value = y.value = 0;
    draw();
  };
  find("#crop-cancel").onclick = () => dialog.close();
  find("#crop-apply").onclick = async () => {
    dialog.inert = true;
    try {
      const blob = await new Promise(resolve => canvas.toBlob(resolve));
      if (!blob) throw new Error("Unable to create the cover.");
      await apply(blob);
      dialog.close();
    } catch (error) {
      find("p").textContent = error.message;
    } finally { dialog.inert = false; }
  };
  dialog.oncancel = event => { if (dialog.inert) event.preventDefault(); };
  document.body.append(dialog);
  const closed = new Promise(resolve => { dialog.onclose = resolve; });
  draw();
  dialog.showModal();
  await closed;
  dialog.remove();
}
