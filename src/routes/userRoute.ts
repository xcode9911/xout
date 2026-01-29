import { Router } from "express";
import { registerUser, loginUser, getAllUsers } from "../controllers/userController.js";
import { authenticate } from "../middleware/authMiddleware.js";

const router = Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.get("/", authenticate, getAllUsers);

export default router;
