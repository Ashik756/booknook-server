import "dotenv/config";
import express from "express";
import cors from "cors";
import { MongoClient, ObjectId } from "mongodb";
import { createRemoteJWKSet, jwtVerify } from "jose";

const app = express();
const port = process.env.PORT || 5000;
const clientUrl = process.env.CLIENT_URL || "http://localhost:3000";

app.use(cors());
app.use(express.json());

const client = new MongoClient(process.env.MONGODB_URI);
const db = client.db("booknook");
const books = db.collection("books");
const borrows = db.collection("borrows");

const JWKS = createRemoteJWKSet(new URL(`${clientUrl}/api/auth/jwks`));

async function verifyToken(req, res, next) {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).send({ message: "Please log in" });
    try {
        const { payload } = await jwtVerify(token, JWKS, { issuer: clientUrl, audience: clientUrl });
        req.user = payload;
        next();
    } catch {
        res.status(401).send({ message: "Invalid token" });
    }
}

app.param("id", (req, res, next, id) => {
    if (!ObjectId.isValid(id)) return res.status(400).send({ message: "Invalid id" });
    next();
});

app.get("/", (req, res) => res.send("BookNook server is running"));

app.get("/books", async (req, res) => {
    const { limit, email } = req.query;
    const query = email ? { addedByEmail: email } : {};
    res.send(await books.find(query).sort({ createdAt: -1 }).limit(Number(limit) || 0).toArray());
});

app.get("/books/:id", verifyToken, async (req, res) => {
    const book = await books.findOne({ _id: new ObjectId(req.params.id) });
    if (!book) return res.status(404).send({ message: "Book not found" });
    res.send(book);
});

app.post("/books", verifyToken, async (req, res) => {
    const { title, author, category, image, description, totalCopies } = req.body;
    const copies = Number(totalCopies) || 1;
    const result = await books.insertOne({
        title, author, category, image, description,
        addedByName: req.user.name,
        addedByEmail: req.user.email,
        totalCopies: copies,
        availableCopies: copies,
        createdAt: new Date(),
    });
    res.status(201).send(result);
});

app.patch("/books/:id", verifyToken, async (req, res) => {
    const filter = { _id: new ObjectId(req.params.id), addedByEmail: req.user.email };
    const book = await books.findOne(filter);
    if (!book) return res.status(403).send({ message: "You can only edit your own book" });

    const { title, author, category, image, description, totalCopies } = req.body;
    const update = { title, author, category, image, description };
    Object.keys(update).forEach((key) => update[key] === undefined && delete update[key]);

    if (totalCopies !== undefined) {
        const total = Number(totalCopies);
        update.totalCopies = total;
        update.availableCopies = Math.max(0, book.availableCopies + total - book.totalCopies);
    }

    res.send(await books.updateOne(filter, { $set: update }));
});

app.delete("/books/:id", verifyToken, async (req, res) => {
    const result = await books.deleteOne({ _id: new ObjectId(req.params.id), addedByEmail: req.user.email });
    if (!result.deletedCount) return res.status(403).send({ message: "You can only delete your own book" });
    res.send(result);
});

app.post("/borrows", verifyToken, async (req, res) => {
    const { bookId } = req.body;
    if (!ObjectId.isValid(bookId)) return res.status(400).send({ message: "Invalid id" });
    const userEmail = req.user.email;

    const own = await books.findOne({ _id: new ObjectId(bookId), addedByEmail: userEmail });
    if (own) {
        return res.status(403).send({ message: "You cannot borrow your own book" });
    }

    if (await borrows.findOne({ bookId, userEmail })) {
        return res.status(409).send({ message: "You already borrowed this book" });
    }

    // copy থাকলে তবেই ১ কমবে
    const book = await books.findOneAndUpdate(
        { _id: new ObjectId(bookId), availableCopies: { $gt: 0 } },
        { $inc: { availableCopies: -1 } }
    );
    if (!book) return res.status(400).send({ message: "Not available" });

    const borrowDate = new Date();
    const returnDate = new Date(borrowDate.getTime() + 7 * 24 * 60 * 60 * 1000);
    const result = await borrows.insertOne({
        bookId, bookTitle: book.title, bookImage: book.image, userEmail, borrowDate, returnDate,
    });
    res.status(201).send(result);
});

app.get("/borrows", verifyToken, async (req, res) => {
    res.send(await borrows.find({ userEmail: req.user.email }).sort({ borrowDate: -1 }).toArray());
});

app.delete("/borrows/:id", verifyToken, async (req, res) => {
    const borrow = await borrows.findOneAndDelete({ _id: new ObjectId(req.params.id), userEmail: req.user.email });
    if (!borrow) return res.status(404).send({ message: "Borrow not found" });
    await books.updateOne({ _id: new ObjectId(borrow.bookId) }, { $inc: { availableCopies: 1 } });
    res.send(borrow);
});

app.listen(port, () => console.log(`Server running on port ${port}`));

export default app;