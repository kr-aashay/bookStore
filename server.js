
const express = require('express');
const fs = require('fs').promises;
const path = require('path');

const app = express();
app.use(express.json());

const BOOKS_FILE = path.join(__dirname, 'books.json');
const DEFAULT_BOOKS = [
  { id: 1, title: "Atomic Habits", author: "James Clear", available: true },
  { id: 2, title: "Deep Work", author: "Cal Newport", available: false }
];

async function readBooksFile() {
  try {
    const text = await fs.readFile(BOOKS_FILE, 'utf8');
    try {
      const data = JSON.parse(text);
      if (!Array.isArray(data)) throw new Error('Books file does not contain an array.');
      return data;
    } catch (parseErr) {
      console.error('books.json is invalid JSON. Replacing with default sample.', parseErr);
      await writeBooksFile(DEFAULT_BOOKS);
      return DEFAULT_BOOKS.slice();
    }
  } catch (err) {
    if (err.code === 'ENOENT') {
      console.warn('books.json not found — creating with default sample.');
      await writeBooksFile(DEFAULT_BOOKS);
      return DEFAULT_BOOKS.slice();
    }
    throw err;
  }
}

async function writeBooksFile(books) {
  const text = JSON.stringify(books, null, 2);
  const tmpPath = BOOKS_FILE + '.tmp';
  await fs.writeFile(tmpPath, text, 'utf8');
  await fs.rename(tmpPath, BOOKS_FILE);
}

function validateBookPayload(payload, requireAll = true) {
  const errors = [];
  if (requireAll) {
    if (!payload || typeof payload !== 'object') errors.push('Request body must be a JSON object.');
    if (!payload.title || typeof payload.title !== 'string') errors.push('title is required and must be a string.');
    if (!payload.author || typeof payload.author !== 'string') errors.push('author is required and must be a string.');
    if (typeof payload.available !== 'boolean') errors.push('available is required and must be boolean.');
  } else {
    if (!payload || typeof payload !== 'object') {
      errors.push('Request body must be a JSON object.');
    } else {
      const hasTitle = Object.prototype.hasOwnProperty.call(payload, 'title');
      const hasAuthor = Object.prototype.hasOwnProperty.call(payload, 'author');
      const hasAvailable = Object.prototype.hasOwnProperty.call(payload, 'available');
      if (!hasTitle && !hasAuthor && !hasAvailable) {
        errors.push('At least one of title, author or available must be provided.');
      } else {
        if (hasTitle && typeof payload.title !== 'string') errors.push('title must be a string.');
        if (hasAuthor && typeof payload.author !== 'string') errors.push('author must be a string.');
        if (hasAvailable && typeof payload.available !== 'boolean') errors.push('available must be boolean.');
      }
    }
  }
  return errors;
}

// GET 
app.get('/books', async (req, res) => {
  try {
    const books = await readBooksFile();
    res.json(books);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to read books file.' });
  }
});

//GET 
app.get('/books/available', async (req, res) => {
  try {
    const books = await readBooksFile();
    const availableBooks = books.filter(b => b && b.available === true);
    res.json(availableBooks);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to read books file.' });
  }
});

// POST 
app.post('/books', async (req, res) => {
  try {
    const payload = req.body;
    const errors = validateBookPayload(payload, true);
    if (errors.length) return res.status(400).json({ errors });

    const books = await readBooksFile();
    const maxId = books.reduce((m, b) => (b && typeof b.id === 'number' && b.id > m ? b.id : m), 0);
    const newId = maxId + 1;
    const newBook = {
      id: newId,
      title: payload.title,
      author: payload.author,
      available: payload.available
    };
    books.push(newBook);
    await writeBooksFile(books);
    res.status(201).json(newBook);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create book.' });
  }
});

// PUT
app.put('/books/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid book id.' });

    const payload = req.body;
    const errors = validateBookPayload(payload, false);
    if (errors.length) return res.status(400).json({ errors });

    const books = await readBooksFile();
    const idx = books.findIndex(b => b && b.id === id);
    if (idx === -1) return res.status(404).json({ error: `No book found with id ${id}.` });

    // Apply updates
    if (Object.prototype.hasOwnProperty.call(payload, 'title')) books[idx].title = payload.title;
    if (Object.prototype.hasOwnProperty.call(payload, 'author')) books[idx].author = payload.author;
    if (Object.prototype.hasOwnProperty.call(payload, 'available')) books[idx].available = payload.available;

    await writeBooksFile(books);
    res.json(books[idx]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update book.' });
  }
});

// DELETE 
app.delete('/books/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid book id.' });

    const books = await readBooksFile();
    const idx = books.findIndex(b => b && b.id === id);
    if (idx === -1) return res.status(404).json({ error: `No book found with id ${id}.` });

    const removed = books.splice(idx, 1)[0];
    await writeBooksFile(books);
    res.json({ message: 'Book deleted.', book: removed });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete book.' });
  }
});

app.use((req, res) => {
  res.status(404).json({ error: 'Route not found.' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Books API running on http://localhost:${PORT}`);
});
