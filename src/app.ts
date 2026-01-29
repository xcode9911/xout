import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cors from "cors";
import userRoutes from "./routes/userRoute.js";
import { setupSocket } from "./socket.js";

const app = express();
const httpServer = createServer(app);


// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Socket.io initialization
const io = new Server(httpServer, {
    cors: {
        origin: "*", // Allow all origins for now
        methods: ["GET", "POST"]
    }
});

setupSocket(io);

// Make io accessible to our routers
app.use((req, res, next) => {
    req.app.set('socketio', io);
    next();
});

export { io };

// Routes
app.get("/", async (req: Request, res: Response) => {
    res.send("This is the backend of Xout Audio Call");
});

app.use("/api/users", userRoutes);

// Load port from .env or fallback to 3000
const PORT = process.env.PORT || 3000;

httpServer.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});