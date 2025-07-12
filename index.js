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
    const postsCollection = db.collection('posts');
    const tagsCollection = db.collection('tags');
    const commentsCollection = db.collection('comments');
    const announcementsCollection = db.collection('announcements');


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

    // GET: Check if username is available
    app.get('/users/check-username', async (req, res) => {
        try {
            const username = req.query.username;

            if (!username) {
                return res.status(400).send({ message: 'Username is required', available: false });
            }

            // Check if username exists in the database
            const user = await usersCollection.findOne({ username: username.toLowerCase() });

            // Return availability status
            if (user) {
                return res.status(200).send({ available: false, message: 'Username is already taken' });
            } else {
                return res.status(200).send({ available: true, message: 'Username is available' });
            }
        } catch (error) {
            console.error('Error checking username availability:', error);
            res.status(500).send({ message: 'Failed to check username availability', available: false });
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
   
    app.get('/users/:email', async (req, res) => {
        const email = req.params.email;
        const query = { email: email };
        const user = await usersCollection.findOne(query);
        res.send(user);
    });


    app.post('/users', async (req, res) => {
        try {
            const email = req.body.email;
            const username = req.body.username?.toLowerCase();
            
            // Check if email already exists
            const emailExists = await usersCollection.findOne({ email });
            if (emailExists) {
                // update last log in
                return res.status(200).send({ message: 'User already exists', inserted: false });
            }
            
            // Check if username is provided and already exists
            if (username) {
                const usernameExists = await usersCollection.findOne({ username });
                if (usernameExists) {
                    return res.status(409).send({ 
                        message: 'Username is already taken', 
                        inserted: false 
                    });
                }
            }
            
            const user = req.body;
            // Ensure username is lowercase for consistency
            if (username) {
                user.username = username;
            }
            
            const result = await usersCollection.insertOne(user);
            res.status(201).send(result);
        } catch (error) {
            console.error('Error creating user:', error);
            res.status(500).send({ message: 'Failed to create user', inserted: false });
        }
    })

    app.get('/get-all-users', async (req, res) => {
        try {
            const users = await usersCollection.find({}).toArray();
            res.send(users);
        } catch (error) {
            console.error('Error fetching users:', error);
            res.status(500).send({ message: 'Failed to fetch users' });
        }
    });
    
    // POST: Create a new post
    app.post('/posts', async (req, res) => {
        try {
            const postData = req.body;
            if (!postData.title || !postData.content) {
                return res.status(400).send({ message: 'Post title and content are required' });
            }
            // Optionally add a createdAt timestamp
            postData.createdAt = new Date();

            const result = await postsCollection.insertOne(postData);
            res.status(201).send({ message: 'Post created successfully', result });
        } catch (error) {
            console.error('Error creating post:', error);
            res.status(500).send({ message: 'Failed to create post' });
        }
    });

    // GET: Fetch all posts 
    app.get('/posts', async (req, res) => {
        try {
            const posts = await postsCollection.find().toArray();
            res.send(posts);
        } catch (error) {
            console.error('Error fetching posts:', error);
            res.status(500).send({ message: 'Failed to fetch posts' });
        }
    });


    // GET: Get total number of posts
    app.get('/posts/count', async (req, res) => {
        try {
            const count = await postsCollection.countDocuments();
            res.send({ totalPosts: count });
        } catch (error) {
            console.error('Error getting total number of posts:', error);
            res.status(500).send({ message: 'Failed to get total number of posts' });
        }
    });


    // GET: Get total number of users
    app.get('/users-count', async (req, res) => {
        try {
            const count = await usersCollection.estimatedDocumentCount();
            console.log('User count result:', count);
            res.send({ totalUsers: count });
        } catch (error) {
            console.error('Error getting total number of users:', error);
            res.status(500).send({ message: 'Failed to get total number of users' });
        }
    });

    // GET: Get total number of comments
    app.get('/comments/count', async (req, res) => {
        try {
            const count = await commentsCollection.countDocuments();
            res.send({ totalComments: count });
        } catch (error) {
            console.error('Error getting total number of comments:', error);
            res.status(500).send({ message: 'Failed to get total number of comments' });
        }
    });


    // GET: Get all tags
    app.get("/tags", async (req, res) => {
        try {
            const tags = await tagsCollection.find().toArray();
            res.send(tags);
        } catch (error) {
            console.error("Error getting tags:", error);
            res.status(500).send({ message: "Failed to get tags" });
        }
    });

    app.put('/tags/:id', async (req, res) => {
        const id = req.params.id;
        const updateData = req.body;

        console.log('Updating tag with ID:', id);
        console.log('Update data:', updateData);

        try {
            const filter = { _id: new ObjectId(id) };
            const updateDoc = { $set: updateData };
            const options = { returnDocument: 'after' };
            
            // In newer MongoDB versions, findOneAndUpdate directly returns the document
            const result = await tagsCollection.findOneAndUpdate(filter, updateDoc, options);
            console.log('Update result:', result);

            if (!result) {
                return res.status(404).send({ message: 'Tag not found' });
            }

            res.send({ message: 'Tag updated successfully', tag: result });
        } catch (error) {
            console.error('Error updating tag:', error);
            res.status(500).send({ message: 'Failed to update tag', error: error.message });
        }
    });

    // Send a ping to confirm a successful connection
    // await client.db("admin").command({ ping: 1 });
    console.log("Pinged your deployment. You successfully connected to MongoDB!");


    app.post('/announcements', async (req, res) => {
        try {
            const announcementData = req.body;
            announcementData.createdAt = new Date();
            const result = await announcementsCollection.insertOne(announcementData);
            res.status(201).send({ message: 'Announcement created successfully', result });
        } catch (error) {
            res.status(500).send({ message: 'Failed to create announcement' });
        }
    });

    write an api to get all 
    
    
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