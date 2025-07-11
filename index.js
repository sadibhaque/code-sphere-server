const express = require('express');
const cors = require('cors');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
require('dotenv').config();


const app = express();
const port = process.env.PORT || 3000;

// middleware
app.use(cors());
app.use(express.json());


const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.tz1fhvr.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;


// // create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});


// const admin = require("firebase-admin");
// const serviceAccount = require("./firebaseAccessTokenKey.json");

// admin.initializeApp({
//   credential: admin.credential.cert(serviceAccount)
// });



// const verifyFirebaseToken = async (req, res, next) => {
//     const authHeader = req.headers.authorization;

//     if (!authHeader || !authHeader.startsWith('Bearer ')) {
//         return res.status(401).send({message: 'Unauthorized access' });
//     }
//     const token = authHeader.split(' ')[1];

//     try {
//         const decoded = await admin.auth().verifyIdToken(token);
//         req.decoded = decoded;
//         next();
//     } catch (error) {
//         return res.status(403).send({message: 'Forbidden access' });
//     }

// }


// const verifyTokenEmail = async (req, res, next) => {
//     if (req.decoded.email !== req.params.email) {
//         return res.status(403).send({ message: 'Forbidden access' });
//     }
//     next();
// }


async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    // await client.connect();

    const db = client.db('codeSphere');
    const usersCollection = db.collection('users');


    app.get("/users/search", async (req, res) => {
        const emailQuery = req.query.email;
        if (!emailQuery) {
            return res.status(400).send({ message: "Missing email query" });
        }

        const regex = new RegExp(emailQuery, "i");

        try {
            const users = await usersCollection
                .find({ email: { $regex: regex } })
                // .project({ email: 1, createdAt: 1, role: 1 })
                .limit(10)
                .toArray();
            res.send(users);
        } catch (error) {
            console.error("Error searching users", error);
            res.status(500).send({ message: "Error searching users" });
        }
    });

    // GET: Get user role by email
    app.get('/users/:email/role', async (req, res) => {
        try {
            const email = req.params.email;

            if (!email) {
                return res.status(400).send({ message: 'Email is required' });
            }

            const user = await usersCollection.findOne({ email });

            if (!user) {
                return res.status(404).send({ message: 'User not found' });
            }

            res.send({ role: user.role || 'user' });
        } catch (error) {
            console.error('Error getting user role:', error);
            res.status(500).send({ message: 'Failed to get role' });
        }
    });


    app.post('/users', async (req, res) => {
        const email = req.body.email;
        const userExists = await usersCollection.findOne({ email })
        if (userExists) {
            // update last log in
            return res.status(200).send({ message: 'User already exists', inserted: false });
        }
        const user = req.body;
        const result = await usersCollection.insertOne(user);
        res.send(result);
    })

    // app.patch("/users/:id/role", verifyFBToken, verifyAdmin, async (req, res) => {
    //     const { id } = req.params;
    //     const { role } = req.body;

    //     if (!["admin", "user"].includes(role)) {
    //         return res.status(400).send({ message: "Invalid role" });
    //     }

    //     try {
    //         const result = await usersCollection.updateOne(
    //             { _id: new ObjectId(id) },
    //             { $set: { role } }
    //         );
    //         res.send({ message: `User role updated to ${role}`, result });
    //     } catch (error) {
    //         console.error("Error updating user role", error);
    //         res.status(500).send({ message: "Failed to update user role" });
    //     }
    // });

    // Send a ping to confirm a successful connection
    // await client.db("admin").command({ ping: 1 });
    console.log("Pinged your deployment. You successfully connected to MongoDB!");
    
    
} finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
}
}
run().catch(console.dir);


app.get('/', (req, res) => {
    res.send('Crud Server is Running !');
})

app.listen(port, () => {
    console.log('port listening on : ', port);
})