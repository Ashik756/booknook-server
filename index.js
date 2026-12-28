import "dotenv/config";
import express from "express";
import cors from "cors";
import { MongoClient, ServerApiVersion } from "mongodb";

const app = express();
const port = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

const client = new MongoClient(process.env.MONGODB_URI, {
    serverApi: ServerApiVersion.v1,
});

const db = client.db("booknook");
export const booksCollection = db.collection("books");
export const borrowsCollection = db.collection("borrows");

app.get("/", (req, res) => {
    res.send("BookNook server is running");
});

app.listen(port, () => {
    console.log(`Server running on port ${port}`);
})

export default app;