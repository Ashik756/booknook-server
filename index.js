import "dotenv/config";
import express from "express";
import cors from "cors";
import { MongoClient} from "mongodb";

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

connectToMongoDB();
app.listen(port, () => {
    console.log(`Server running on port ${port}`);
})

export default app;