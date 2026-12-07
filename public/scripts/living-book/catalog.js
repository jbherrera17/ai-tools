import thinkAndGrowRich from './books/think-and-grow-rich.js';

// Register another book here. The renderer consumes the same content schema.
export const books = [thinkAndGrowRich];
export const getBook = id => books.find(book => book.id === id);
