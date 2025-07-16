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


const admin = require("firebase-admin");
const decodedKey = Buffer.from(process.env.FB_KEY, 'base64').toString('utf8');
const serviceAccount = JSON.parse(decodedKey);


admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const verifyFirebaseToken = async (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).send({message: 'Unauthorized access' });
    }
    const token = authHeader.split(' ')[1];

    try {
        const decoded = await admin.auth().verifyIdToken(token);
        req.decoded = decoded;
        next();
    } catch (error) {
        return res.status(403).send({message: 'Forbidden access' });
    }

}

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
    const reportedCommentsCollection = db.collection('reportedComments');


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

    
    app.patch('/users/:id/role', async (req, res) => {
        try {
            const id = req.params.id;
            const { role } = req.body;

            if (!role) {
                return res.status(400).send({ message: 'Role is required' });
            }

            if (role !== 'admin' && role !== 'user') {
                return res.status(400).send({ message: 'Invalid role. Must be either "admin" or "user"' });
            }

            const result = await usersCollection.updateOne(
                { _id: new ObjectId(id) },
                { $set: { role } }
            );

            if (result.matchedCount === 0) {
                return res.status(404).send({ message: 'User not found' });
            }

            res.send({ message: 'User role updated successfully', result });
        } catch (error) {
            console.error('Error updating user role:', error);
            res.status(500).send({ message: 'Failed to update user role' });
        }
    });

    app.patch('/users/:id/badge', async (req, res) => {
        try {
            const id = req.params.id;
            const { badge } = req.body;


            if (!badge) {
                return res.status(400).send({ message: 'Badge is required' });
            }

            if (badge !== 'gold' && badge !== 'silver' && badge !== 'bronze') {
                return res.status(400).send({ message: 'Invalid badge. Must be either "gold", "silver", or "bronze"' });
            }

            const result = await usersCollection.updateOne(
                { _id: new ObjectId(id) },
                { $set: { badge } }
            );

            if (result.matchedCount === 0) {
                return res.status(404).send({ message: 'User not found' });
            }

            res.send({ message: 'User badge updated successfully', result });
        } catch (error) {
            console.error('Error updating user badge:', error);
            res.status(500).send({ message: 'Failed to update user role' });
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

    

    // GET: Search posts by tags (must come before /posts/:id to avoid routing conflicts)
    app.get('/posts/search', async (req, res) => {
        try {
            const { tags } = req.query;

            if (!tags) {
                return res.status(400).json({ error: 'Tags query parameter is required' });
            }

            // Split search terms and clean them (handle both comma and space separation)
            const searchTerms = tags
                .split(/[,\s]+/)
                .filter(term => term.trim().length > 0)
                .map(term => term.trim());

            if (searchTerms.length === 0) {
                return res.json([]);
            }

            // Create case-insensitive regex patterns for partial matching
            const searchRegexes = searchTerms.map(term => new RegExp(term, 'i'));

            // Find posts where any tag matches any search term
            const posts = await postsCollection.find({
                tagList: {
                    $in: searchRegexes
                }
            }).sort({ createdAt: -1 }).toArray();

            res.json(posts);
        } catch (error) {
            console.error('Search error:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    });


    app.get('/posts-count-by-user/:email', async (req, res) => {
        try {
            const userEmail = req.params.email;
            if (!userEmail) {
                return res.status(400).send({ message: 'User email is required' });
            }
            const postCount = await postsCollection.countDocuments({ authorEmail: userEmail });
            res.send({ userEmail, postCount });
        } catch (error) {
            console.error('Error counting posts for user:', error);
            res.status(500).send({ message: 'Failed to count posts for user' });
        }
    });

    // GET: Get posts by specific tag (exact match)
    app.get('/posts/tag/:tag', async (req, res) => {
        try {
            const { tag } = req.params;

            if (!tag) {
                return res.status(400).json({ error: 'Tag parameter is required' });
            }

            // Decode the tag parameter in case it contains special characters
            const decodedTag = decodeURIComponent(tag);

            // Find posts that contain the exact tag (case-insensitive)
            const posts = await postsCollection.find({
                tagList: {
                    $elemMatch: {
                        $regex: new RegExp(`^${decodedTag}$`, 'i')
                    }
                }
            }).sort({ createdAt: -1 }).toArray();

            res.json(posts);
        } catch (error) {
            console.error('Tag filter error:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    });

    app.get('/posts/:id', async (req, res) => {
        try {
            const id = req.params.id;
            const post = await postsCollection.findOne({ _id: new ObjectId(id) });
            if (!post) {
                return res.status(404).send({ message: 'Post not found' });
            }
            res.send(post);
        } catch (error) {
            console.error('Error fetching post:', error);
            res.status(500).send({ message: 'Error fetching post' });
        }
    });

    // PATCH: Update post votes (upvote/downvote)
    app.patch('/posts/:id/vote', async (req, res) => {
        try {
            const postId = req.params.id;
            const { voteType, userId } = req.body; // voteType: 'up' or 'down'
            
            if (!voteType || !userId) {
                return res.status(400).send({ message: 'Vote type and user ID are required' });
            }

            if (!['up', 'down'].includes(voteType)) {
                return res.status(400).send({ message: 'Vote type must be "up" or "down"' });
            }

            // Find the post
            const post = await postsCollection.findOne({ _id: new ObjectId(postId) });
            if (!post) {
                return res.status(404).send({ message: 'Post not found' });
            }

            // Initialize vote tracking arrays if they don't exist
            if (!post.upvotedBy) post.upvotedBy = [];
            if (!post.downvotedBy) post.downvotedBy = [];

            let updateQuery = {};
            let message = '';

            const hasUpvoted = post.upvotedBy.includes(userId);
            const hasDownvoted = post.downvotedBy.includes(userId);

            if (voteType === 'up') {
                if (hasUpvoted) {
                    // Remove upvote
                    updateQuery = {
                        $inc: { upvotes: -1 },
                        $pull: { upvotedBy: userId }
                    };
                    message = 'Upvote removed';
                } else {
                    // Add upvote and remove downvote if exists
                    updateQuery = {
                        $inc: { upvotes: 1 },
                        $addToSet: { upvotedBy: userId }
                    };
                    message = 'Upvoted successfully';
                    
                    // If user had downvoted, remove downvote
                    if (hasDownvoted) {
                        updateQuery.$inc.downvotes = -1;
                        updateQuery.$pull = { downvotedBy: userId };
                    }
                }
            } else if (voteType === 'down') {
                if (hasDownvoted) {
                    // Remove downvote
                    updateQuery = {
                        $inc: { downvotes: -1 },
                        $pull: { downvotedBy: userId }
                    };
                    message = 'Downvote removed';
                } else {
                    // Add downvote and remove upvote if exists
                    updateQuery = {
                        $inc: { downvotes: 1 },
                        $addToSet: { downvotedBy: userId }
                    };
                    message = 'Downvoted successfully';
                    
                    // If user had upvoted, remove upvote
                    if (hasUpvoted) {
                        updateQuery.$inc.upvotes = -1;
                        updateQuery.$pull = { upvotedBy: userId };
                    }
                }
            }

            // Update the post
            const result = await postsCollection.updateOne(
                { _id: new ObjectId(postId) },
                updateQuery
            );

            if (result.modifiedCount === 0) {
                return res.status(400).send({ message: 'Failed to update vote' });
            }

            // Get updated post data
            const updatedPost = await postsCollection.findOne({ _id: new ObjectId(postId) });

            res.send({ 
                message,
                upvotes: updatedPost.upvotes || 0,
                downvotes: updatedPost.downvotes || 0,
                hasUpvoted: updatedPost.upvotedBy?.includes(userId) || false,
                hasDownvoted: updatedPost.downvotedBy?.includes(userId) || false
            });

        } catch (error) {
            console.error('Error updating vote:', error);
            res.status(500).send({ message: 'Failed to update vote' });
        }
    });

    // GET: Get total number of posts
    app.get('/posts-count', verifyFirebaseToken, async (req, res) => {
        try {
            const count = await postsCollection.countDocuments();
            res.send({ totalPosts: count });
        } catch (error) {
            console.error('Error getting total number of posts:', error);
            res.status(500).send({ message: 'Failed to get total number of posts' });
        }
    });


    app.get('/posts/user-posts/:email', async (req, res) => {
        try {
            const email = req.params.email;
            if (!email) {
                return res.status(400).send({ message: 'Email is required' });
            }
            const posts = await postsCollection
                .find({ authorEmail: email })
                .sort({ createdAt: -1 })
                .toArray();
            res.send(posts);
        } catch (error) {
            console.error('Error fetching posts by email:', error);
            res.status(500).send({ message: 'Failed to fetch posts by email' });
        }
    });

    // GET: Get total number of users
    app.get('/users-count',  verifyFirebaseToken, async (req, res) => {
        try {
            const count = await usersCollection.estimatedDocumentCount();
            res.send({ totalUsers: count });
        } catch (error) {
            console.error('Error getting total number of users:', error);
            res.status(500).send({ message: 'Failed to get total number of users' });
        }
    });

    // GET: Get total number of comments
    app.get('/comments-count', verifyFirebaseToken, async (req, res) => {
        try {
            const count = await commentsCollection.countDocuments();
            res.send({ totalComments: count });
        } catch (error) {
            console.error('Error getting total number of comments:', error);
            res.status(500).send({ message: 'Failed to get total number of comments' });
        }
    });

    app.get('/announcements-count', async (req, res) => {
        try {
            const count = await announcementsCollection.countDocuments();
            res.send({ totalAnnouncements: count });
        } catch (error) {
            console.error('Error counting announcements:', error);
            res.status(500).send({ message: 'Failed to count announcements' });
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

        try {
            const filter = { _id: new ObjectId(id) };
            const updateDoc = { $set: updateData };
            const options = { returnDocument: 'after' };
            
            // In newer MongoDB versions, findOneAndUpdate directly returns the document
            const result = await tagsCollection.findOneAndUpdate(filter, updateDoc, options);

            if (!result) {
                return res.status(404).send({ message: 'Tag not found' });
            }

            res.send({ message: 'Tag updated successfully', tag: result });
        } catch (error) {
            console.error('Error updating tag:', error);
            res.status(500).send({ message: 'Failed to update tag', error: error.message });
        }
    });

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

    app.get('/announcements', async (req, res) => {
        try {
            const announcements = await announcementsCollection.find().toArray();
            res.status(200).send(announcements);
        } catch (error) {
            console.error('Error fetching announcements:', error);
            res.status(500).send({ message: 'Failed to fetch announcements' });
        }
    });


    app.post('/comments', async (req, res) => {
        try {
            const commentData = req.body;
            
            // Basic validation: Ensure required fields are provided
            if (!commentData.postId || !commentData.text || !commentData.userEmail) {
                return res.status(400).send({ message: 'Missing required comment data' });
            }
            
            // If createdAt wasn't set on client, set it here
            if (!commentData.createdAt) {
                commentData.createdAt = new Date().toISOString();
            }

            const result = await commentsCollection.insertOne(commentData);
    
            
            res.status(201).send({ 
                message: 'Comment added successfully', 
                commentId: result.insertedId 
            });
        } catch (error) {
            console.error('Error posting comment:', error);
            res.status(500).send({ message: 'Failed to post comment' });
        }
    });

    // GET: Get comments for a specific post
    app.get('/comments/:postId', async (req, res) => {
        try {
            const postId = req.params.postId;
            
            const comments = await commentsCollection
                .find({ postId })
                .sort({ createdAt: -1 }) // Newest first
                .toArray();
                
            res.send(comments);
        } catch (error) {
            console.error('Error fetching comments for post:', error);
            res.status(500).send({ message: 'Failed to fetch comments' });
        }
    });

    
    app.get('/comment/:id', async (req, res) => {
        try {
            const id = req.params.id;
            const comment = await commentsCollection.findOne({ _id: new ObjectId(id) });
            if (!comment) {
                return res.status(404).send({ message: "Comment not found" });
            }
            res.send(comment);
        } catch (error) {
            console.error("Error fetching comment:", error);
            res.status(500).send({ message: "Failed to fetch comment" });
        }
    });

    app.delete('/comment-delete/:id', async (req, res) => {
        try {
            const id = req.params.id;
            const comment = await commentsCollection.findOne({ _id: new ObjectId(id) });
            if (!comment) {
                return res.status(404).send({ message: 'Comment not found' });
            }
            // Delete the comment
            await commentsCollection.deleteOne({ _id: new ObjectId(id) });

            // Decrement the comment count for the corresponding post
            await postsCollection.updateOne(
                { _id: new ObjectId(comment.postId) },
                { $inc: { commentsCount: -1 } }
            );

            res.send({ message: 'Comment deleted successfully' });
        } catch (error) {
            console.error('Error deleting comment:', error);
            res.status(500).send({ message: 'Failed to delete comment' });
        }
    });

    app.post('/comments', async (req, res) => {
        try {
            const commentData = req.body;
            
            // Basic validation: Ensure required fields are provided
            if (!commentData.postId || !commentData.text || !commentData.userEmail) {
                return res.status(400).send({ message: 'Missing required comment data' });
            }
            
            // If createdAt wasn't set on client, set it here
            if (!commentData.createdAt) {
                commentData.createdAt = new Date().toISOString();
            }

            const result = await commentsCollection.insertOne(commentData);
            
            res.status(201).send({ 
                message: 'Comment added successfully', 
                commentId: result.insertedId 
            });
        } catch (error) {
            console.error('Error posting comment:', error);
            res.status(500).send({ message: 'Failed to post comment' });
        }
    });    



    app.post('/reports', async (req, res) => {
        try {
            const reportData = req.body;
            reportData.createdAt = new Date();

            const result = await reportedCommentsCollection.insertOne(reportData);
            res.status(201).send({ message: 'Report created successfully', reportId: result.insertedId });
        } catch (error) {
            console.error('Error reporting comment:', error);
            res.status(500).send({ message: 'Failed to create report' });
        }
    });

    app.get('/get-reports', async (req, res) => {
        try {
            const reports = await reportedCommentsCollection.find().toArray();
            res.send(reports);
        } catch (error) {
            console.error('Error fetching reports:', error);
            res.status(500).send({ message: 'Failed to fetch reports' });
        }
    });

    app.patch("/comment-status/:id", async (req, res) => {
        const { id } = req.params;
        const { status } = req.body;

        if (!status) {
            return res.status(400).send({ message: "Status is required" });
        }

        try {
            const result = await reportedCommentsCollection.updateOne(
                { _id: new ObjectId(id) },
                { $set: { status } }
            );

            if (result.modifiedCount === 0) {
                return res.status(404).send({ message: "Comment not found" });
            }

            res.send({ message: "Status updated successfully" });
        } catch (error) {
            console.error("Error updating comment status:", error);
            res.status(500).send({ message: "Internal server error" });
        }
    });

    app.patch('/users/:email/profile', async (req, res) => {
        try {
            const email = req.params.email;
            const { displayName, photoURL, aboutMe } = req.body;

            if (!email) {
                return res.status(400).send({ message: 'Email is required' });
            }

            // Build update object with only provided fields
            const updateData = {};
            if (displayName !== undefined) updateData.displayName = displayName;
            if (photoURL !== undefined) updateData.photoURL = photoURL;
            if (aboutMe !== undefined) updateData.aboutMe = aboutMe;

            if (Object.keys(updateData).length === 0) {
                return res.status(400).send({ message: 'No update data provided' });
            }

            const result = await usersCollection.updateOne(
                { email: email },
                { $set: updateData }
            );

            if (result.matchedCount === 0) {
                return res.status(404).send({ message: 'User not found' });
            }

            res.send({ 
                message: 'User profile updated successfully', 
                result,
                updatedFields: Object.keys(updateData)
            });
        } catch (error) {
            console.error('Error updating user profile:', error);
            res.status(500).send({ message: 'Failed to update user profile' });
        }
    });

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