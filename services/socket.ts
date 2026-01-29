import { io, Socket } from 'socket.io-client';

const SOCKET_URL = 'http://192.168.1.200:8000';

class SocketService {
    private socket: Socket | null = null;
    private listeners: Map<string, (data: any) => void> = new Map();

    connect(userId?: string) {
        if (this.socket?.connected) return;

        console.log('Connecting to socket server at:', SOCKET_URL);
        this.socket = io(SOCKET_URL, {
            transports: ['websocket'],
            forceNew: true
        });

        this.socket.on('connect', () => {
            console.log('Connected to socket server. ID:', this.socket?.id);
            if (userId) {
                this.joinRoom(userId);
            }
            // Re-attach all registered listeners
            this.listeners.forEach((callback, event) => {
                this.socket?.off(event);
                this.socket?.on(event, callback);
            });
        });

        this.socket.on('connect_error', (error) => {
            console.error('Socket connection error:', error.message);
        });

        this.socket.on('disconnect', (reason) => {
            console.log('Disconnected from socket server. Reason:', reason);
        });
    }

    joinRoom(roomID: string) {
        console.log(`Emitting join-room: ${roomID}`);
        this.socket?.emit('join-room', roomID);
    }

    callUser(to: string, fromName: string, fromEmail: string, fromUserId: string, offer?: any) {
        console.log(`Emitting call-user to: ${to} from ${fromName} (${fromUserId})`);
        this.socket?.emit('call-user', {
            to: to.toString(),
            offer: {
                name: fromName,
                email: fromEmail,
                userId: fromUserId,
                sdp: offer // WebRTC Offer
            }
        });
    }

    private registerListener(event: string, callback: (data: any) => void) {
        this.listeners.set(event, callback);
        if (this.socket) {
            this.socket.off(event); // Remove existing to prevent stacking
            this.socket.on(event, callback);
        }
    }

    onIncomingCall(callback: (data: any) => void) {
        this.registerListener('call-user', callback);
    }

    onUserStatusUpdate(callback: (data: string[]) => void) {
        this.registerListener('user-status', callback);
    }

    onCallAnswered(callback: (data: any) => void) {
        this.registerListener('answer-call', callback);
    }

    onCallEnded(callback: (data: any) => void) {
        this.registerListener('end-call', callback);
    }

    onIceCandidate(callback: (data: any) => void) {
        this.registerListener('ice-candidate', callback);
    }

    answerCall(to: string, answer: any) {
        console.log(`Emitting answer-call to: ${to}`);
        this.socket?.emit('answer-call', { to: to.toString(), answer });
    }

    sendIceCandidate(to: string, candidate: any) {
        if (!this.socket?.connected) return;
        this.socket?.emit('ice-candidate', { to: to.toString(), candidate });
    }

    endCall(to: string) {
        console.log(`Emitting end-call to: ${to}`);
        this.socket?.emit('end-call', { to: to.toString() });
    }

    removeListener(event: string) {
        this.listeners.delete(event);
        this.socket?.off(event);
    }

    disconnect() {
        console.log('Manual socket disconnect');
        this.socket?.disconnect();
        this.socket = null;
    }
}

export const socketService = new SocketService();
