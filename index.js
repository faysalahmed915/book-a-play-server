const express = require('express');
const app = express();
const cors = require('cors');
require('dotenv').config();
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const port = process.env.PORT || 3000

const admin = require("firebase-admin");
const serviceAccount = require('./firebase-admin-service-key.json');

app.use(express.json())
app.use(cors())



const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.cvrlul4.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});






async function run() {
  try {
    const UsersCollection = client.db('BookaPlayDB').collection('users');

    // ✅ GET /api/users
    app.get('/api/users', async (req, res) => {
      try {
        const users = await UsersCollection.find().toArray();
        res.status(200).json(users);
      } catch (error) {
        console.error("Error fetching users:", error);
        res.status(500).json({ message: "Server error" });
      }
    });

    // ✅ POST /api/users
    app.post('/api/users', async (req, res) => {
      try {
        const user = req.body;

        if (!user.name || !user.email || !user.photo) {
          return res.status(400).json({ message: "Missing required fields" });
        }

        const existingUser = await UsersCollection.findOne({ email: user.email });

        if (existingUser) {
          return res.status(409).json({
            message: "User already exists",
            inserted: false,
            user: existingUser,
          });
        }

        const result = await UsersCollection.insertOne(user);

        if (result.insertedId) {
          res.status(201).json({
            message: "User registered successfully",
            inserted: true,
            userId: result.insertedId,
          });
        } else {
          res.status(500).json({ message: "User insertion failed" });
        }
      } catch (error) {
        console.error("Error registering user:", error);
        res.status(500).json({ message: "Internal Server Error" });
      }
    });

    // ✅ Optional: Confirm DB connection
    await client.db("admin").command({ ping: 1 });
    console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } finally {
    // await client.close(); // keep commented if using persistent server
  }
}

run().catch(console.dir);







app.get('/', (req, res) => {
  res.send('user server is running')
})

// const users = [
//   { id: 1, name: 'John Doe' },
//   { id: 2, name: 'Jane Doe' },
//   { id: 3, name: 'Jim Doe' },
// ]

// app.get('/users', (req, res) => {
//   res.json(users)
// })


// Start the server
app.listen(port, () => {
  console.log(`Example app listening on port ${port}`)
})
