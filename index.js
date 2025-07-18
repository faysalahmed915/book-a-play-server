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
    const CourtCollection = client.db('BookaPlayDB').collection('courts');
    const BookingCollection = client.db('BookaPlayDB').collection('bookings');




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

    // GET /api/users/role?email=user@example.com
    app.get('/api/users/role', async (req, res) => {
      const email = req.query.email
      if (!email) return res.status(400).json({ role: null })

      const user = await UsersCollection.findOne({ email })
      if (!user) return res.status(404).json({ role: null })

      res.json({ role: user.role })
    })

    app.post('/api/users', async (req, res) => {
      try {
        const user = req.body;

        if (!user.email) {
          return res.status(400).json({ message: "Missing required fields" });
        }

        const now = new Date().toISOString();

        const existingUser = await UsersCollection.findOne({ email: user.email });

        if (existingUser) {
          const now = new Date().toISOString();

          // Update last_logged_in and push to login_history
          await UsersCollection.updateOne(
            { email: user.email },
            {
              $set: { last_logged_in: now },
              $push: { login_history: now }
            }
          );

          return res.status(200).json({
            message: "User already exists. Login time updated.",
            inserted: false,
            user: existingUser,
          });
        }

        // New user data with defaults
        const newUser = {
          name: user.name || "",           // fallback to empty name if not provided
          email: user.email,
          photo: user.photo || "",         // fallback to empty photo
          role: user.role || "user",
          created_at: now,
          last_logged_in: now,
          login_history: [now],
        };

        const result = await UsersCollection.insertOne(newUser); // ✅ fixed line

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



    // PATCH /api/users/:id/role/:role
    app.patch('/api/users/:id/role/:role', async (req, res) => {
      try {
        const userId = req.params.id;
        const newRole = req.params.role;

        const validRoles = ["user", "member", "admin"];
        if (!validRoles.includes(newRole)) {
          return res.status(400).json({ message: "Invalid role" });
        }

        const user = await UsersCollection.findOne({ _id: new ObjectId(userId) });

        if (!user) {
          return res.status(404).json({ message: "User not found" });
        }

        if (user.role === newRole) {
          return res.status(400).json({ message: "User already has role: " + newRole });
        }

        // Build dynamic timestamp field based on new role
        const timestampField =
          newRole === "admin" ? "admin_at" :
            newRole === "member" ? "member_at" :
              null;

        const updateDoc = {
          role: newRole,
        };

        if (timestampField) {
          updateDoc[timestampField] = new Date().toISOString();
        }

        const result = await UsersCollection.updateOne(
          { _id: new ObjectId(userId) },
          { $set: updateDoc }
        );

        if (result.modifiedCount > 0) {
          res.status(200).json({
            success: true,
            message: `Role updated to ${newRole}`,
            timestamp_field: timestampField,
            time_set: updateDoc[timestampField] || null,
          });
        } else {
          res.status(500).json({ message: "Role update failed" });
        }

      } catch (error) {
        console.error("Error updating role:", error);
        res.status(500).json({ message: "Internal Server Error" });
      }
    });



    // GET /api/users/profile?email=example@example.com
    app.get('/api/users/profile', async (req, res) => {
      try {
        const email = req.query.email;

        if (!email) {
          return res.status(400).json({ message: 'Email query parameter is required' });
        }

        const user = await UsersCollection.findOne({ email });

        if (!user) {
          return res.status(404).json({ message: 'User not found' });
        }

        // Optionally exclude sensitive data here, e.g., password, tokens, etc.
        // For example:
        // delete user.password;

        res.status(200).json(user);
      } catch (error) {
        console.error('Error fetching user profile:', error);
        res.status(500).json({ message: 'Internal Server Error' });
      }
    });




    // GET /api/courts
    app.get('/api/courts', async (req, res) => {
      try {
        const courts = await CourtCollection.find().toArray();
        res.status(200).json(courts);
      } catch (error) {
        console.error("Error fetching courts:", error);
        res.status(500).json({ message: "Server error" });
      }
    });




    app.post('/api/courts', async (req, res) => {
      try {
        const court = req.body;

        // Basic validation - adjust according to your courtData schema
        // if (
        //   !court.name ||
        //   !court.type ||
        //   !court.pricePerSlot ||
        //   !Array.isArray(court.slots) ||
        //   court.slots.length === 0
        // ) {
        //   return res.status(400).json({ message: 'Missing required court fields' });
        // }
        console.log(court);
        // Insert into MongoDB
        const result = await CourtCollection.insertOne(court);

        if (result.insertedId) {
          res.status(201).json({
            message: 'Court added successfully',
            courtId: result.insertedId,
          });
        } else {
          res.status(500).json({ message: 'Failed to add court' });
        }
      } catch (error) {
        console.error('Error adding court:', error);
        res.status(500).json({ message: 'Internal Server Error' });
      }
    });











    // ✅ GET Bookings by courtId and date
    app.get('/api/bookings', async (req, res) => {
      try {
        // 🟡 Extract all possible filters from query string
        const { courtId, date, email, status } = req.query;

        // ✅ Build the query object dynamically
        const query = {};

        // 🔹 Only add filters if values exist
        if (courtId) {
          query.courtId = courtId;
        }

        if (date) {
          query.date = date;
        }

        if (email) {
          query.userEmail = email; // or use RegExp for case-insensitive
        }

        if (status) {
          query.status = status;
        }

        // 🔍 Fetch data using the dynamically built query
        const bookings = await BookingCollection.find(query).toArray();

        // ✅ Return the filtered bookings
        res.status(200).json(bookings);
      } catch (err) {
        console.error("Get bookings error:", err);
        res.status(500).json({ message: 'Internal Server Error' });
      }
    });




    // ✅ POST New Booking
    app.post('/api/bookings', async (req, res) => {
      try {
        const booking = req.body;

        if (
          !booking.userEmail ||
          !booking.courtId ||
          !booking.date ||
          !booking.slots ||
          booking.slots.length === 0
        ) {
          return res.status(400).json({ message: 'Missing booking fields' });
        }

        // default booking status and timestamp
        booking.status = 'pending';
        booking.createdAt = new Date().toISOString();

        

        // 🟡 STEP 1: Check if the user exists and has role "user"
        const user = await UsersCollection.findOne({ email: booking.userEmail });

        if (user && user.role === 'user') {
          // 🟢 STEP 2: Promote user to "member" and set member_at timestamp
          await UsersCollection.updateOne(
            { email: booking.userEmail },
            {
              $set: {
                role: 'member',
                member_at: new Date().toISOString(),
              }
            }
          );

          console.log(`User ${booking.userEmail} promoted to 'member'`);
        }


        // ✅ STEP 3: Insert the booking
        const result = await BookingCollection.insertOne(booking);

        if (result.insertedId) {
          res.status(201).json({ message: 'Booking request submitted', id: result.insertedId });
        } else {
          res.status(500).json({ message: 'Booking request failed' });
        }
      } catch (err) {
        console.error("Booking error:", err);
        res.status(500).json({ message: 'Internal Server Error' });
      }
    });



    // ✅ PATCH Booking
    app.patch('/api/bookings/:id', async (req, res) => {
      try {
        const { id } = req.params;
        const { status } = req.body;

        if (!['approved', 'rejected'].includes(status)) {
          return res.status(400).json({ message: 'Invalid status' });
        }

        const result = await BookingCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: { status } }
        );

        if (result.modifiedCount === 1) {
          res.status(200).json({ message: `Booking ${status}` });
        } else {
          res.status(404).json({ message: 'Booking not found' });
        }
      } catch (err) {
        console.error("Update status error:", err);
        res.status(500).json({ message: 'Internal Server Error' });
      }
    });




    // ✅ DELETE Booking
    app.delete('/api/bookings/:id', async (req, res) => {
      try {
        const id = req.params.id;
        const result = await BookingCollection.deleteOne({ _id: new ObjectId(id) });

        if (result.deletedCount === 1) {
          res.status(200).json({ message: 'Booking cancelled' });
        } else {
          res.status(404).json({ message: 'Booking not found' });
        }
      } catch (err) {
        console.error("Delete booking error:", err);
        res.status(500).json({ message: 'Internal Server Error' });
      }
    });










    // ✅ Optional: Confirm DB connection
    // await client.db("admin").command({ ping: 1 });
    // console.log("Pinged your deployment. You successfully connected to MongoDB!");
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




// const updateUserRole = async (userId, role) => {
//   try {
//     const res = await axios.patch(`/api/users/${userId}/role/${role}`);
//     Swal.fire("Success", res.data.message, "success");
//   } catch (err) {
//     console.error(err);
//     Swal.fire("Error", "Could not update user role", "error");
//   }
// };
