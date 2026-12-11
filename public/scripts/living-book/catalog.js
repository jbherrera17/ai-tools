import thinkAndGrowRich from './books/think-and-grow-rich.js';

// Bundled editions are the offline fallback. Studio editions are loaded through the published library API.
export const books = [thinkAndGrowRich];
export const getBook = id => books.find(book => book.id === id);
