import type { Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import prisma from "../models/index.js";

export const registerUser = async (req: Request, res: Response): Promise<void> => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            res.status(400).json({ message: "Please provide all required fields" });
            return;
        }

        const userExists = await prisma.user.findUnique({
            where: { email }
        });

        if (userExists) {
            res.status(400).json({ message: "User already exists" });
            return;
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const user = await prisma.user.create({
            data: {
                name,
                email,
                password: hashedPassword
            }
        });

        const token = jwt.sign(
            { id: user.id },
            process.env.JWT_SECRET || "fallback_secret",
            { expiresIn: "30d" }
        );

        res.status(201).json({
            id: user.id,
            name: user.name,
            email: user.email,
            token
        });
    } catch (error) {
        console.error("Register Error:", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
};

export const loginUser = async (req: Request, res: Response): Promise<void> => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            res.status(400).json({ message: "Please provide all required fields" });
            return;
        }

        const user = await prisma.user.findUnique({
            where: { email }
        });

        if (!user || !(await bcrypt.compare(password, user.password))) {
            res.status(401).json({ message: "Invalid email or password" });
            return;
        }

        const token = jwt.sign(
            { id: user.id },
            process.env.JWT_SECRET || "fallback_secret",
            { expiresIn: "30d" }
        );

        res.status(200).json({
            id: user.id,
            name: user.name,
            email: user.email,
            token
        });
    } catch (error) {
        console.error("Login Error:", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
};

export const getAllUsers = async (req: Request, res: Response): Promise<void> => {
    try {
        // From authMiddleware
        const currentUserId = (req as any).user?.id;

        const users = await prisma.user.findMany({
            where: {
                id: {
                    not: currentUserId
                }
            },
            select: {
                id: true,
                name: true,
                email: true,
                createdAt: true
            }
        });

        res.status(200).json(users);
    } catch (error) {
        console.error("Get All Users Error:", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
};
