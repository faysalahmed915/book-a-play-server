const express = require('express');
const app = express();
const cors = require('cors');
require('dotenv').config();
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');

const Stripe = require("stripe");
const stripe = Stripe(process.env.STRIPE_SECRET_KEY);

const port = process.env.PORT || 3000

const admin = require("firebase-admin");
const serviceAccount = require('./firebase-admin-service-key.json');

app.use(express.json())
app.use(cors())

// ✅ Added fallback in case env vars are missing
const dbUser = process.env.DB_USER || "defaultUser";
const dbPass = process.env.DB_PASS || "defaultPass";

const uri = `mongodb+srv://${dbUser}:${dbPass}@cluster0.cvrlul4.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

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



// Middleware to verify Firebase ID token from Authorization header
const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized: No token provided" });
  }

  const idToken = authHeader.split(" ")[1];

  try {
    const decodedToken = await admin.auth().verifyIdToken(idToken);
    req.user = decodedToken; // You can access user info later via req.user
    next();
  } catch (error) {
    console.error("Token verification failed:", error);
    return res.status(401).json({ message: "Unauthorized: Invalid token" });
  }
};



// Middleware to verify if user is admin
const verifyAdmin = async (req, res, next) => {
  try {
    // Ensure verifyToken ran before this and set req.user
    const userEmail = req.user.email;
    if (!userEmail) {
      return res.status(403).json({ message: "Forbidden: No user email found" });
    }

    // Fetch user info from DB
    const user = await UsersCollection.findOne({ email: userEmail });
    if (!user) {
      return res.status(403).json({ message: "Forbidden: User not found" });
    }

    // Check if role is admin
    if (user.role !== "admin") {
      return res.status(403).json({ message: "Forbidden: Admins only" });
    }

    // User is admin, proceed
    next();
  } catch (error) {
    console.error("Admin verification error:", error);
    res.status(500).json({ message: "Server error" });
  }
};



let UsersCollection, CouponCollection, BookingCollection, PaymentCollection, AnnouncementCollection;

// CourtCollection, BookingCollection, PaymentCollection, AnnouncementCollection, CouponCollection;





async function run() {
  try {
    UsersCollection = client.db('BookaPlayDB').collection('users');

    CourtCollection = client.db('BookaPlayDB').collection('courts');
    BookingCollection = client.db('BookaPlayDB').collection('bookings');
    PaymentCollection = client.db('BookaPlayDB').collection('payments');
    AnnouncementCollection = client.db('BookaPlayDB').collection('announcements');
    CouponCollection = client.db('BookaPlayDB').collection('coupons');




    // -------- USERS --------
    // ✅ GET /api/users
    app.get('/api/users', verifyToken, verifyAdmin, async (req, res) => {
      try {
        const users = await UsersCollection.find().toArray();
        res.status(200).json(users);
      } catch (error) {
        console.error("Error fetching users:", error.message || error);
        res.status(500).json({ message: "Server error" });
      }
    });

    // GET /api/users/role?email=user@example.com
    app.get('/api/users/role', verifyToken, async (req, res) => {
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


// PATCH /api/users/:id
app.patch('/api/users/:id', verifyToken, async (req, res) => {
  try {
    const userId = req.params.id;
    const { name, phone, address, photo } = req.body;

    const user = await UsersCollection.findOne({ _id: new ObjectId(userId) });
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const updateDoc = {};
    if (name !== undefined) updateDoc.name = name;
    if (phone !== undefined) updateDoc.phone = phone;
    if (address !== undefined) updateDoc.address = address;
    if (photo !== undefined) updateDoc.photo = photo;

    const result = await UsersCollection.updateOne(
      { _id: new ObjectId(userId) },
      { $set: updateDoc }
    );

    if (result.modifiedCount > 0) {
      res.status(200).json({ success: true, message: "Profile updated successfully", updatedFields: updateDoc });
    } else {
      res.status(200).json({ success: false, message: "No changes were made" });
    }
  } catch (error) {
    console.error("Error updating profile:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
});



    // PATCH /api/users/:id/role/:role
    app.patch('/api/users/:id/role/:role', verifyToken, verifyAdmin, async (req, res) => {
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
    app.get('/api/users/profile', verifyToken, async (req, res) => {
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



    // -------- COURTS --------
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







    // -------------------------------
    // BOOKINGS
    // -------------------------------
    app.get('/api/bookings', async (req, res) => {
      const { courtId, date, email, status } = req.query;
      const query = {};
      if (courtId) query.courtId = courtId;
      if (date) query.date = date;
      if (email) query.userEmail = email;
      if (status) query.status = status;

      const bookings = await BookingCollection.find(query).toArray();
      res.json(bookings);
    });

    app.get('/api/bookings/:id', async (req, res) => {
      const booking = await BookingCollection.findOne({ _id: new ObjectId(req.params.id) });
      if (!booking) return res.status(404).json({ message: "Booking not found" });
      res.json(booking);
    });

    app.post('/api/bookings', async (req, res) => {
      const booking = req.body;
      if (!booking.userEmail || !booking.courtId || !booking.date || !booking.slots?.length)
        return res.status(400).json({ message: "Missing fields" });

      booking.status = "pending";
      booking.createdAt = new Date().toISOString();

      const user = await UsersCollection.findOne({ email: booking.userEmail });
      if (user?.role === "user") {
        await UsersCollection.updateOne(
          { email: booking.userEmail },
          { $set: { role: "member", member_at: new Date().toISOString() } }
        );
      }

      const result = await BookingCollection.insertOne(booking);
      res.status(201).json({ message: "Booking added", id: result.insertedId });
    });

    app.patch('/api/bookings/:id', async (req, res) => {
      const { status } = req.body;
      if (!["approved", "rejected"].includes(status))
        return res.status(400).json({ message: "Invalid status" });

      const result = await BookingCollection.updateOne(
        { _id: new ObjectId(req.params.id) },
        { $set: { status } }
      );

      res.json({ message: `Booking ${status}`, modified: result.modifiedCount });
    });

    app.delete('/api/bookings/:id', async (req, res) => {
      const result = await BookingCollection.deleteOne({ _id: new ObjectId(req.params.id) });
      res.json({ message: "Booking deleted", deleted: result.deletedCount });
    });


    // ✅ Get confirmed bookings
    // app.get("/api/bookings/confirmed", async (req, res) => {
    //   try {
    //     const bookings = await client
    //       .db("BookaPlayDB")
    //       .collection("bookings")
    //       .find({ status: "confirmed" })
    //       .sort({ createdAt: -1 }) // optional: newest first
    //       .toArray();
    //     res.send(bookings);
    //   } catch (err) {
    //     console.error("Error fetching confirmed bookings", err);
    //     res.status(500).send({ message: "Internal Server Error" });
    //   }
    // });




    // -------------------------------
    // PAYMENTS
    // -------------------------------

    // 🟨 THIS WAS PROBABLY NOT CALLED PROPERLY FROM FRONTEND


    app.get('/api/payments', async (req, res) => {
      try {
        const { email } = req.query;
        const filter = email ? { email } : {};
        const payments = await PaymentCollection.find(filter).sort({ paidAt: -1 }).toArray();
        res.send(payments);
      } catch (error) {
        console.error("Error fetching payments:", error);
        res.status(500).json({ message: "Internal Server Error" });
      }
    });



    // ✅ CORRECT PATH: POST /api/payment/create-payment-intent
    app.post("/api/payment/create-payment-intent", async (req, res) => {
      const { price } = req.body;

      try {
        const paymentIntent = await stripe.paymentIntents.create({
          amount: price * 100,
          currency: "usd",
          payment_method_types: ["card"]
        });

        res.send({ clientSecret: paymentIntent.client_secret });
      } catch (error) {
        console.error("Stripe error:", error);
        res.status(500).send({ error: error.message });
      }
    });

    // ✅ RECORD PAYMENT INFO
    app.post('/api/payments', async (req, res) => {
      const { bookingId, transactionId, email, amount, discountedAmount } = req.body;
      if (!bookingId || !transactionId || !email || !amount)
        return res.status(400).json({ message: "Missing payment info" });

      const payment = {
        bookingId: new ObjectId(bookingId),
        transactionId,
        email,
        amount,
        discountedAmount,
        paidAt: new Date().toISOString(),
      };
      // PaymentsCollection
      const result = await PaymentCollection.insertOne(payment);
      await BookingCollection.updateOne(
        { _id: new ObjectId(bookingId) },
        { $set: { status: "confirmed", transactionId } }
      );

      res.status(201).json({ message: "Payment recorded", id: result.insertedId });
    });






    // ------------------------------------------
    // CREATE Announcement
    // POST /api/announcements
    // ------------------------------------------
    app.post('/api/announcements', async (req, res) => {
      try {
        const { title, description } = req.body;

        if (!title || !description) {
          return res.status(400).json({ message: 'Title and description are required' });
        }

        const announcement = {
          title,
          description,
          createdAt: new Date().toISOString()
        };

        const result = await AnnouncementCollection.insertOne(announcement);
        res.status(201).json({
          message: 'Announcement created successfully',
          id: result.insertedId,
        });
      } catch (error) {
        console.error('Error creating announcement:', error);
        res.status(500).json({ message: 'Internal Server Error' });
      }
    });


    // ------------------------------------------
    // GET all Announcements
    // GET /api/announcements
    // ------------------------------------------
    app.get('/api/announcements', async (req, res) => {
      try {
        const announcements = await AnnouncementCollection
          .find()
          .sort({ createdAt: -1 }) // Show latest first
          .toArray();

        res.status(200).json(announcements);
      } catch (error) {
        console.error('Error fetching announcements:', error);
        res.status(500).json({ message: 'Internal Server Error' });
      }
    });


    // ------------------------------------------
    // GET Single Announcement
    // GET /api/announcements/:id
    // ------------------------------------------
    app.get('/api/announcements/:id', async (req, res) => {
      try {
        const id = req.params.id;

        const announcement = await AnnouncementCollection.findOne({ _id: new ObjectId(id) });

        if (!announcement) {
          return res.status(404).json({ message: 'Announcement not found' });
        }

        res.status(200).json(announcement);
      } catch (error) {
        console.error('Error getting announcement:', error);
        res.status(500).json({ message: 'Internal Server Error' });
      }
    });


    // ------------------------------------------
    // UPDATE Announcement
    // PATCH /api/announcements/:id
    // ------------------------------------------
    app.patch('/api/announcements/:id', async (req, res) => {
      try {
        const id = req.params.id;
        const { title, description } = req.body;

        const updateDoc = {
          $set: {
            title,
            description,
            updatedAt: new Date().toISOString(),
          },
        };

        const result = await AnnouncementCollection.updateOne(
          { _id: new ObjectId(id) },
          updateDoc
        );

        if (result.matchedCount === 0) {
          return res.status(404).json({ message: 'Announcement not found' });
        }

        res.status(200).json({ message: 'Announcement updated successfully' });
      } catch (error) {
        console.error('Error updating announcement:', error);
        res.status(500).json({ message: 'Internal Server Error' });
      }
    });


    // ------------------------------------------
    // DELETE Announcement
    // DELETE /api/announcements/:id
    // ------------------------------------------
    app.delete('/api/announcements/:id', async (req, res) => {
      try {
        const id = req.params.id;

        const result = await AnnouncementCollection.deleteOne({ _id: new ObjectId(id) });

        if (result.deletedCount === 0) {
          return res.status(404).json({ message: 'Announcement not found' });
        }

        res.status(200).json({ message: 'Announcement deleted successfully' });
      } catch (error) {
        console.error('Error deleting announcement:', error);
        res.status(500).json({ message: 'Internal Server Error' });
      }
    });






    // -------------------------------
    // COUPONS
    // -------------------------------

    // CREATE Coupon
    // app.post('/api/coupons', verifyJWT, verifyAdmin, async (req, res) => {
    // ✅ Create Coupon
    app.post('/api/coupons', async (req, res) => {
      const { code, discount, expiresAt } = req.body;
      if (!code || !discount)
        return res.status(400).send({ message: 'Code & discount required' });

      const existing = await CouponCollection.findOne({ code });
      if (existing)
        return res.status(409).send({ message: 'Coupon already exists' });

      const result = await CouponCollection.insertOne({
        code,
        discount,
        createdAt: new Date(),
        expiresAt: expiresAt ? new Date(expiresAt) : null,
      });
      res.send(result);
    });

    // ✅ Get All Coupons
    app.get('/api/coupons', async (req, res) => {
      const coupons = await CouponCollection.find().toArray();
      res.send(coupons);
    });

    // ✅ Get a Coupon by Code
    // GET /api/coupons/:code
    app.get("/api/coupons/:code", async (req, res) => {
      try {
        const { code } = req.params;
        if (!CouponCollection) return res.status(500).json({ error: "DB not ready" });

        const coupon = await CouponCollection.findOne({ code: code.toLowerCase() });
        if (!coupon) return res.status(404).json({ error: "Invalid coupon" });

        const now = new Date();
        const expiry = new Date(coupon.expiresAt);
        if (expiry < now) return res.status(400).json({ error: "Coupon expired" });

        res.json({
          code: coupon.code,
          discount: coupon.discount,
          expiresAt: coupon.expiresAt,
        });
      } catch (err) {
        console.error("Coupon validation error:", err);
        res.status(500).json({ error: "Server error validating coupon" });
      }
    });







    // ✅ Update Coupon (without middleware for now)
    app.patch('/api/coupons/:id', async (req, res) => {
      const { id } = req.params;
      const { code, discount, expiresAt } = req.body;

      const result = await CouponCollection.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            code,
            discount,
            expiresAt: expiresAt ? new Date(expiresAt) : null,
          },
        }
      );
      res.send(result);
    });

    // ✅ Delete Coupon (without middleware for now)
    app.delete('/api/coupons/:id', async (req, res) => {
      const result = await CouponCollection.deleteOne({ _id: new ObjectId(req.params.id) });
      res.send(result);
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
