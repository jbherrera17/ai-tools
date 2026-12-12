export function bookSummary(book) {
  if (book.bookSummary) return book.bookSummary;
  if (book.id === "think-and-grow-rich" && book.preface)
    return "Napoleon Hill explores how a definite desire becomes a plan, and how faith, specialized knowledge, persistence and cooperation can help carry it out. The book invites you to choose an aim of your own and decide what you will give in return.";
  if (book.description !== `Explore ${book.title} through guided reading and practical reflection.`)
    return book.description;
  const topics = new Intl.ListFormat("en").format(book.sessions.slice(0,4).map(s => s.title));
  return `${book.author} explores ${topics} in ${book.title}. ${book.sessions[0].description}`.slice(0,1500);
}
