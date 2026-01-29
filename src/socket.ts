import { Server, Socket } from "socket.io";

const onlineUsers = new Map<string, string>();

export const setupSocket = (io: Server) => {
    io.on("connection", (socket: Socket) => {
        console.log("A user connected:", socket.id);

        // 1. Modified join-room to track online status
        socket.on("join-room", (userId: string | number) => {
            if (userId) {
                const userIdStr = userId.toString();
                socket.join(userIdStr);
                onlineUsers.set(socket.id, userIdStr);

                console.log(`User ${userIdStr} joined and is now Online`);

                // Broadcast the new list of online user IDs to everyone
                io.emit("user-status", Array.from(new Set(onlineUsers.values())));
            }
        });

        // 2. Relay the call signal to the target user's room
        socket.on("call-user", ({ to, offer }: { to: string | number, offer: any }) => {
            console.log(`Relaying call from ${socket.id} to room ${to}`);
            io.to(to.toString()).emit("call-user", {
                from: socket.id,
                offer
            });
        });

        // 3. Relay the answer back to the caller
        socket.on("answer-call", ({ to, answer }: { to: string | number, answer: any }) => {
            console.log(`Relaying answer to user room: ${to}`);
            io.to(to.toString()).emit("answer-call", {
                from: socket.id,
                answer
            });
        });

        // 4. Relay ICE candidates
        socket.on("ice-candidate", ({ to, candidate }: { to: string | number, candidate: any }) => {
            console.log(`Relaying ICE candidate to user room: ${to}`);
            io.to(to.toString()).emit("ice-candidate", {
                from: socket.id,
                candidate
            });
        });

        // 5. Relay the end-call signal
        socket.on("end-call", ({ to }: { to: string | number }) => {
            console.log(`Ending call to room ${to}`);
            io.to(to.toString()).emit("end-call", { from: socket.id });
        });

        // 6. Handle Disconnection
        socket.on("disconnect", () => {
            onlineUsers.delete(socket.id);
            // Update everyone with the new online list
            io.emit("user-status", Array.from(new Set(onlineUsers.values())));
            console.log("User disconnected:", socket.id);
        });
    });
};
