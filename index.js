import "dotenv/config";
import express from "express";
import cors from "cors";
import { MongoClient, ObjectId } from "mongodb";

const app = express();
const port = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not defined in env");
}

const client = new MongoClient(process.env.MONGODB_URI);

const db = client.db("booknook");
export const booksCollection = db.collection("books");
export const borrowsCollection = db.collection("borrows");

export async function connectToMongoDB() {
    try {
        await client.connect();
        console.log("You successfully connected to MongoDB!");
        return client;
    } catch (err) {
        console.dir(err);
    }
}

app.get("/", (req, res) => {
    res.send("BookNook server is running");
});

// id ভুল হলে আগেই আটকে দেয়
app.param("id", (req, res, next, id) => {
    if (!ObjectId.isValid(id)) return res.status(400).send({ message: "Invalid id" });
    next();
});

// সব বই  (?limit=6 → নতুন ৬টা, ?email= → আমার বই)
app.get("/books", async (req, res) => {
    const { limit, email } = req.query;
    const query = email ? { addedByEmail: email } : {};
    const books = await booksCollection
        .find(query)
        .sort({ createdAt: -1 })
        .limit(Number(limit) || 0)
        .toArray();
    res.send(books);
})

// Get book details by id
app.get("/books", async (req, res) => {
    const book = await booksCollection.findOne({ _id: new ObjectId(req.params.id) });
    if (!book) return res.send.status(404).send({ message: "Book not found" });
    res.send(book);
})

// Post book
app.post("/books", async (req, res) => {
    const { title, author, category, image, description, totalCopies, addedByName, addedByEmail } = req.body;
    const copies = Number(totalCopies) || 1;
    const result = await booksCollection.insertOne({
        title, author, category, image, description,
        addedByName, addedByEmail,
        totalCopies: copies,
        availableCopies: copies,
        createdAt: new Date(),
    });
    res.status(201).send(result);
})

//Edit books
app.patch("/books/:id", async (req, res) => {
    const filter = { _id: new ObjectId(req.params.id) };
    const book = await booksCollection.findOne(filter);
    if (!book) return res.status(404).send({ message: "Book not found" });

    const { title, author, category, image, description, totalCopies } = req.body;
    const update = { title, author, category, image, description };

    Object.keys(update).forEach((key) => update[key] === undefined && delete update[key]);

    if (totalCopies !== undefined) {
        const total = Number(totalCopies);
        update.totalCopies = total;
        update.availableCopies = Math.max(0, book.availableCopies + total - book.totalCopies);
    }

    const result = await booksCollection.updateOne(filter, { $set: update });
    res.send(result);
})

//Delete books 
app.delete("/books/:id", async (req, res) => {
  const result = await booksCollection.deleteOne({ _id: new ObjectId(req.params.id) });
  res.send(result);
});

connectToMongoDB();
app.listen(port, () => {
    console.log(`Server running on port ${port}`);
})

export default app;