import { api } from '@/services/api';
import { socketService } from '@/services/socket';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, RefreshControl, StyleSheet, Text, TouchableOpacity, Vibration, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// Safe Audio Module Handling
let useAudioPlayer: any = null;
try {
    const ExpoAudio = require('expo-audio');
    useAudioPlayer = ExpoAudio.useAudioPlayer;
} catch (e) {
    console.log('Expo Audio native module not found, using fallbacks.');
}

interface User {
    id: string;
    name: string;
    email: string;
    createdAt?: string;
}

export default function DashboardPage() {
    const router = useRouter();
    const [users, setUsers] = useState<User[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [incomingCall, setIncomingCall] = useState<any>(null);
    const [currentUser, setCurrentUser] = useState<any>(null);
    const [onlineUsers, setOnlineUsers] = useState<string[]>([]);
    const player = useAudioPlayer ? useAudioPlayer('https://assets.mixkit.co/active_storage/sfx/2358/2358-preview.mp3') : null;

    const stopRinger = async () => {
        try {
            if (player) {
                player.pause();
            }
        } catch (error) {
            console.error('Failed to stop ringer:', error);
        }
    };

    const fetchUsers = async () => {
        try {
            const data = await api.getAllUsers();
            if (Array.isArray(data)) {
                setUsers(data);
            }
        } catch (error) {
            console.error('Failed to fetch users:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        const init = async () => {
            const userData = await AsyncStorage.getItem('userData');
            if (userData) {
                const user = JSON.parse(userData);
                setCurrentUser(user);
                socketService.connect(user.id.toString());
            } else {
                socketService.connect();
            }
            fetchUsers();
        };

        init();

        // 1. User Status Updates
        socketService.onUserStatusUpdate((onlineIds: string[]) => {
            console.log('Online users updated:', onlineIds);
            setOnlineUsers(onlineIds);
        });

        // 2. Incoming Call with Ringer
        socketService.onIncomingCall(async (data) => {
            console.log('Incoming call received:', data);
            setIncomingCall(data);
            Vibration.vibrate([500, 1000, 500, 1000], true);

            // Start Ringer
            try {
                if (player) {
                    player.loop = true;
                    player.play();
                }
            } catch (error) {
                console.error('Failed to play ringer:', error);
            }
        });

        socketService.onCallEnded(() => {
            console.log('Call ended signal received');
            setIncomingCall(null);
            Vibration.cancel();
            stopRinger();
        });

        return () => {
            socketService.disconnect();
            Vibration.cancel();
            stopRinger();
        };
    }, []);

    const handleRefresh = () => {
        setRefreshing(true);
        fetchUsers();
    };

    const handleLogout = async () => {
        await api.logout();
        router.replace('/login');
    };

    const handleCall = async (user: User) => {
        console.log('Navigating to Calling screen for:', user.name);
        router.push({
            pathname: '/Calling',
            params: {
                name: user.name,
                email: user.email,
                userId: user.id.toString()
            }
        });
    };

    const getInitials = (name: string) => {
        if (!name) return '??';
        return name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
    };

    const renderItem = ({ item }: { item: User }) => {
        const isOnline = onlineUsers.includes(item.id.toString());
        return (
            <View style={styles.userCard}>
                <View style={styles.userInfo}>
                    <View style={styles.avatarContainer}>
                        <View style={styles.avatar}>
                            <Text style={styles.avatarText}>{getInitials(item.name)}</Text>
                        </View>
                        {isOnline && <View style={styles.statusDot} />}
                    </View>
                    <View style={styles.textContainer}>
                        <Text style={styles.userName}>{item.name}</Text>
                        <Text style={styles.userEmail}>{item.email}</Text>
                    </View>
                </View>
                <TouchableOpacity
                    style={styles.callButton}
                    activeOpacity={0.7}
                    onPress={() => handleCall(item)}
                >
                    <Ionicons name="call" size={22} color="#FFFFFF" />
                </TouchableOpacity>
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar style="dark" />
            <View style={styles.header}>
                <Text style={styles.title}>Contacts</Text>
                <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
                    <Ionicons name="log-out-outline" size={24} color="#1E293B" />
                </TouchableOpacity>
            </View>

            {loading ? (
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                    <ActivityIndicator size="large" color="#D2042D" />
                </View>
            ) : (
                <FlatList
                    data={users}
                    renderItem={renderItem}
                    keyExtractor={item => item.id.toString()}
                    contentContainerStyle={styles.listContent}
                    showsVerticalScrollIndicator={false}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#D2042D" />
                    }
                    ListEmptyComponent={
                        <View style={{ alignItems: 'center', marginTop: 50 }}>
                            <Text style={{ color: '#94A3B8' }}>No users found</Text>
                        </View>
                    }
                />
            )}
            {incomingCall && (
                <Modal transparent animationType="slide" visible={!!incomingCall}>
                    <View style={styles.modalOverlay}>
                        <View style={styles.incomingCallCard}>
                            <Text style={styles.incomingCallTitle}>Incoming Call</Text>
                            <View style={styles.avatarLarge}>
                                <Text style={styles.avatarTextLarge}>{getInitials(incomingCall.offer.name)}</Text>
                            </View>
                            <Text style={styles.callerName}>{incomingCall.offer.name}</Text>
                            <Text style={styles.callerEmail}>{incomingCall.offer.email}</Text>

                            <View style={styles.modalButtons}>
                                <TouchableOpacity
                                    style={[styles.modalButton, styles.rejectButton]}
                                    onPress={async () => {
                                        await stopRinger();
                                        if (incomingCall?.offer?.userId) {
                                            socketService.endCall(incomingCall.offer.userId);
                                        }
                                        setIncomingCall(null);
                                        Vibration.cancel();
                                    }}
                                >
                                    <Ionicons name="close" size={30} color="#FFFFFF" />
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[styles.modalButton, styles.acceptButton]}
                                    onPress={async () => {
                                        await stopRinger();
                                        setIncomingCall(null);
                                        Vibration.cancel();
                                        router.push({
                                            pathname: '/Calling',
                                            params: {
                                                name: incomingCall.offer.name,
                                                email: incomingCall.offer.email,
                                                userId: incomingCall.offer.userId,
                                                incoming: 'true',
                                                sdp: incomingCall.offer.sdp ? JSON.stringify(incomingCall.offer.sdp) : ''
                                            }
                                        });
                                    }}
                                >
                                    <Ionicons name="call" size={30} color="#FFFFFF" />
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#FFFFFF',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 25,
        paddingVertical: 20,
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
    },
    title: {
        fontSize: 28,
        fontWeight: '800',
        color: '#1E293B',
    },
    logoutButton: {
        padding: 8,
    },
    listContent: {
        paddingHorizontal: 20,
        paddingTop: 15,
        paddingBottom: 40,
    },
    userCard: {
        backgroundColor: '#F8FAFC',
        borderRadius: 20,
        padding: 16,
        marginBottom: 15,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    userInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    avatar: {
        width: 54,
        height: 54,
        borderRadius: 18,
        backgroundColor: '#F1F5F9',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 15,
    },
    avatarContainer: {
        position: 'relative',
    },
    statusDot: {
        width: 14,
        height: 14,
        borderRadius: 7,
        backgroundColor: '#10B981', // Green for online
        position: 'absolute',
        bottom: -2,
        right: 12,
        borderWidth: 2,
        borderColor: '#F8FAFC',
    },
    avatarText: {
        color: '#D2042D',
        fontSize: 18,
        fontWeight: '700',
    },
    textContainer: {
        flex: 1,
    },
    userName: {
        fontSize: 17,
        fontWeight: '700',
        color: '#1E293B',
    },
    userEmail: {
        fontSize: 14,
        color: '#94A3B8',
        marginTop: 2,
    },
    callButton: {
        width: 48,
        height: 48,
        borderRadius: 16,
        backgroundColor: '#D2042D', // Cherry red for call
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#D2042D',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 4,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(255, 255, 255, 0.95)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    incomingCallCard: {
        width: '85%',
        backgroundColor: '#FFFFFF',
        borderRadius: 30,
        padding: 40,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    incomingCallTitle: {
        color: '#D2042D',
        fontSize: 14,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 2,
        marginBottom: 30,
    },
    avatarLarge: {
        width: 100,
        height: 100,
        borderRadius: 50,
        backgroundColor: '#F1F5F9',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 20,
        borderWidth: 2,
        borderColor: '#D2042D',
    },
    avatarTextLarge: {
        color: '#D2042D',
        fontSize: 40,
        fontWeight: 'bold',
    },
    callerName: {
        color: '#1E293B',
        fontSize: 24,
        fontWeight: '800',
    },
    callerEmail: {
        color: '#94A3B8',
        fontSize: 14,
        marginTop: 5,
        marginBottom: 40,
    },
    modalButtons: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        width: '100%',
    },
    modalButton: {
        width: 70,
        height: 70,
        borderRadius: 35,
        justifyContent: 'center',
        alignItems: 'center',
    },
    rejectButton: {
        backgroundColor: '#EF4444',
    },
    acceptButton: {
        backgroundColor: '#10B981',
    },
});
