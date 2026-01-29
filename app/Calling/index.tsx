import { socketService } from '@/services/socket';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
// import { AudioModule } from 'expo-audio'; // Static import removed to prevent crash on Expo Go
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Dimensions, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width, height } = Dimensions.get('window');

// --- Safe Native Module Handling ---
let WebRTC: any = null;
try {
    WebRTC = require('react-native-webrtc');
} catch (e) {
    console.log('WebRTC native module not found, using fallbacks.');
}

const isNativeModuleAvailable = !!WebRTC && !!WebRTC.mediaDevices && !!WebRTC.RTCPeerConnection;

const SafeRTCView = (props: any) => {
    if (isNativeModuleAvailable && WebRTC.RTCView) {
        return <WebRTC.RTCView {...props} />;
    }
    return <View style={{ backgroundColor: '#F1F5F9', flex: 1 }} />;
};
// --- Safe Audio Module Handling ---
let AudioModule: any = null;
try {
    const ExpoAudio = require('expo-audio');
    AudioModule = ExpoAudio.AudioModule;
} catch (e) {
    console.log('Expo Audio native module not found, using fallbacks.');
}
// ------------------------------------

const configuration = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
    ],
};

export default function CallingPage() {
    const router = useRouter();
    const params = useLocalSearchParams();
    const { name, email, userId, incoming, sdp: incomingSdp } = params;

    const [timer, setTimer] = useState(0);
    const [localStream, setLocalStream] = useState<any>(null);
    const [remoteStream, setRemoteStream] = useState<any>(null);
    const [callStatus, setCallStatus] = useState(incoming === 'true' ? 'Incoming Call' : 'Calling...');
    const [isMuted, setIsMuted] = useState(false);
    const [isSpeakerOn, setIsSpeakerOn] = useState(true);
    const isNavigating = useRef(false);

    const pc = useRef<any>(null);
    const candidateQueue = useRef<any[]>([]);

    useEffect(() => {
        const interval = setInterval(() => {
            setTimer((prev) => prev + 1);
        }, 1000);

        const initCall = async () => {
            if (!isNativeModuleAvailable) {
                console.error('WebRTC Native Module NOT available. You are likely in Expo Go.');
                Alert.alert(
                    'Native Build Required',
                    'This feature requires a Development Build. Audio calling will not work in Expo Go.\n\nSee: https://docs.expo.dev/development/introduction/'
                );
                return;
            }

            try {
                console.log('--- Initializing Call ---');

                // 1. Request Permissions and Set Audio Mode
                console.log('Requesting permissions...');
                let audioPermissionGranted = false;
                if (AudioModule?.requestRecordingPermissionsAsync) {
                    const audioPermission = await AudioModule.requestRecordingPermissionsAsync();
                    audioPermissionGranted = audioPermission.status === 'granted';
                } else {
                    console.warn('AudioModule not available, skipping recording permission check.');
                    // In some environments, we might want to assume permission or fail gracefully
                    // For now, let's treat missing module as "not granted" for safety or "granted" to allow flow
                    audioPermissionGranted = true; // Temporary bypass for development if module is missing
                }

                // Camera removed - audio only

                // If module is available but permission denied, then fail
                if (AudioModule && !audioPermissionGranted) {
                    Alert.alert(
                        'Permissions Required',
                        'This app needs microphone access to make audio calls. Please enable them in your settings.'
                    );
                    router.back();
                    return;
                }

                if (AudioModule?.setAudioModeAsync) {
                    await AudioModule.setAudioModeAsync({
                        allowsRecording: true,
                        playsInSilentMode: true,
                        shouldPlayInBackground: true,
                        interruptionMode: 'duckOthers',
                    });
                }

                // 2. Get Local Stream (Audio Only)
                console.log('Requesting local stream (Audio Only)...');
                const stream = await WebRTC.mediaDevices.getUserMedia({
                    audio: true,
                    video: false,
                });
                setLocalStream(stream);

                // 3. Setup Peer Connection
                pc.current = new WebRTC.RTCPeerConnection(configuration);

                stream.getTracks().forEach((track: any) => {
                    pc.current?.addTrack(track, stream);
                });

                pc.current.onicecandidate = (event: any) => {
                    if (event.candidate && userId) {
                        console.log('Sending ICE candidate...');
                        socketService.sendIceCandidate(userId as string, event.candidate);
                    }
                };

                pc.current.onconnectionstatechange = () => {
                    console.log('Connection state change:', pc.current?.connectionState);
                    if (pc.current?.connectionState === 'connected') {
                        setCallStatus('Connected');
                    }
                };

                pc.current.ontrack = (event: any) => {
                    console.log('Remote track received!');
                    if (event.streams && event.streams[0]) {
                        setRemoteStream(event.streams[0]);
                    }
                };

                // 4. Handle Signaling
                if (incoming === 'true' && incomingSdp) {
                    console.log('Handling incoming call signaling...');
                    try {
                        const parsedSdp = JSON.parse(incomingSdp as string);
                        if (!parsedSdp) throw new Error('SDP is null after parsing');

                        const desc = new WebRTC.RTCSessionDescription(parsedSdp);
                        await pc.current.setRemoteDescription(desc);
                        console.log('Remote description set (Receiver)');

                        // Process queued candidates (rare on receiver but good for consistency)
                        while (candidateQueue.current.length > 0) {
                            const candidate = candidateQueue.current.shift();
                            console.log('Processing queued ICE candidate (Receiver)');
                            await pc.current.addIceCandidate(new WebRTC.RTCIceCandidate(candidate));
                        }

                        const answer = await pc.current.createAnswer();
                        await pc.current.setLocalDescription(answer);

                        if (userId) {
                            socketService.answerCall(userId as string, answer);
                        }
                    } catch (parseErr) {
                        console.error('Failed to parse or set remote SDP:', parseErr);
                        throw parseErr;
                    }
                } else if (incoming !== 'true' && userId) {
                    console.log('Initiating outgoing call signaling...');
                    const offer = await pc.current.createOffer({});
                    await pc.current.setLocalDescription(offer);

                    const userData = await AsyncStorage.getItem('userData');
                    if (userData) {
                        const currentUser = JSON.parse(userData);
                        console.log('Emitting call-user with SDP offer');
                        socketService.callUser(userId as string, currentUser.name, currentUser.email, currentUser.id.toString(), offer);
                    }
                }
            } catch (err) {
                console.error('Call initialization failed:', err);
                if (!isNavigating.current) {
                    isNavigating.current = true;
                    Alert.alert('Call Error', 'Failed to initialize call properly. Please try again.');
                    router.back();
                }
            }
        };

        if (isNativeModuleAvailable) {
            initCall();
        }

        // Socket Listeners
        socketService.onCallAnswered(async (data) => {
            if (pc.current && data.answer) {
                console.log('Remote answer received');
                try {
                    const desc = new WebRTC.RTCSessionDescription(data.answer);
                    await pc.current.setRemoteDescription(desc);
                    console.log('Remote description set (Caller)');

                    // Process queued candidates
                    while (candidateQueue.current.length > 0) {
                        const candidate = candidateQueue.current.shift();
                        console.log('Processing queued ICE candidate');
                        await pc.current.addIceCandidate(new WebRTC.RTCIceCandidate(candidate));
                    }
                } catch (err) {
                    console.error('Failed to set remote description on answer:', err);
                }
            }
        });

        socketService.onIceCandidate(async (data) => {
            if (pc.current && data.candidate) {
                if (pc.current.remoteDescription && pc.current.remoteDescription.type) {
                    console.log('Remote ICE candidate added immediately');
                    await pc.current.addIceCandidate(new WebRTC.RTCIceCandidate(data.candidate));
                } else {
                    console.log('Remote ICE candidate queued (handoff not complete)');
                    candidateQueue.current.push(data.candidate);
                }
            }
        });

        socketService.onCallEnded(() => {
            console.log('Call ended signal received');
            handleEndCall(false); // don't emit end-call back
        });

        return () => {
            clearInterval(interval);
            // Remove listeners when leaving the screen
            socketService.removeListener('answer-call');
            socketService.removeListener('ice-candidate');
            socketService.removeListener('end-call');
            cleanup();
        };
    }, []);

    const cleanup = () => {
        localStream?.getTracks().forEach((track: any) => track.stop());
        pc.current?.close();
        pc.current = null;
    };

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    const handleEndCall = (emit = true) => {
        if (isNavigating.current) return;
        isNavigating.current = true;

        if (emit && userId) {
            socketService.endCall(userId as string);
        }
        cleanup();
        if (router.canGoBack()) {
            router.back();
        }
    };

    const toggleMute = () => {
        if (localStream) {
            const audioTracks = localStream.getAudioTracks();
            if (audioTracks.length > 0) {
                audioTracks[0].enabled = !audioTracks[0].enabled;
                setIsMuted(!audioTracks[0].enabled);
            }
        }
    };



    const toggleSpeaker = async () => {
        try {
            const newSpeakerState = !isSpeakerOn;
            if (AudioModule?.setAudioModeAsync) {
                await AudioModule.setAudioModeAsync({
                    allowsRecording: true,
                    playsInSilentMode: true,
                    shouldPlayInBackground: true,
                    interruptionMode: 'duckOthers',
                });
            }
            setIsSpeakerOn(newSpeakerState);
        } catch (error) {
            console.error('Failed to toggle speaker:', error);
        }
    };

    const getInitials = (name: string | string[] | undefined) => {
        if (!name || typeof name !== 'string') return '??';
        return name.split(' ').map((n) => n[0]).join('').toUpperCase().substring(0, 2);
    };

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar style="dark" />
            <View style={styles.content}>
                <View style={styles.header}>
                    <Text style={[styles.statusText, callStatus === 'Connected' && { color: '#10B981' }]}>
                        {callStatus}
                    </Text>
                    <Text style={styles.timerText}>{formatTime(timer)}</Text>
                </View>

                {/* Audio Call - Show User Info */}
                <View style={styles.audioCallContainer}>
                    <View style={styles.userInfoContainer}>
                        <View style={styles.avatarLarge}>
                            <Text style={styles.avatarTextLarge}>{getInitials(name as string)}</Text>
                        </View>
                        <Text style={styles.userNameText}>{name || 'Unknown User'}</Text>
                        <Text style={styles.userEmailText}>{email || 'No email provided'}</Text>
                    </View>
                </View>

                <View style={styles.controlsContainer}>
                    <View style={styles.secondaryControls}>
                        <TouchableOpacity
                            style={[styles.controlButton, isMuted && { backgroundColor: '#EF4444', borderColor: '#EF4444' }]}
                            onPress={toggleMute}
                        >
                            <Ionicons name={isMuted ? 'mic-off' : 'mic'} size={28} color="#FFFFFF" />
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.controlButton, isSpeakerOn && { backgroundColor: '#D2042D', borderColor: '#D2042D' }]}
                            onPress={toggleSpeaker}
                        >
                            <Ionicons name={isSpeakerOn ? "volume-high" : "volume-medium"} size={28} color="#FFFFFF" />
                        </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                        style={styles.endCallButton}
                        activeOpacity={0.8}
                        onPress={() => handleEndCall()}
                    >
                        <Ionicons name="call-outline" size={32} color="#FFFFFF" style={{ transform: [{ rotate: '135deg' }] }} />
                    </TouchableOpacity>
                </View>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#FFFFFF',
    },
    content: {
        flex: 1,
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: 40,
        paddingBottom: 60,
    },
    audioCallContainer: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: '#FFFFFF',
        justifyContent: 'center',
        alignItems: 'center',
    },
    remoteVideo: {
        ...StyleSheet.absoluteFillObject,
    },
    localVideoWrapper: {
        position: 'absolute',
        top: 60,
        right: 20,
        width: 120,
        height: 180,
        borderRadius: 20,
        overflow: 'hidden',
        borderWidth: 2,
        borderColor: '#D2042D',
        backgroundColor: '#F1F5F9',
        zIndex: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.5,
        shadowRadius: 10,
        elevation: 15,
    },
    localVideo: {
        flex: 1,
    },
    header: {
        alignItems: 'center',
    },
    statusText: {
        color: '#D2042D',
        fontSize: 18,
        fontWeight: '600',
        letterSpacing: 1,
    },
    timerText: {
        color: '#94A3B8',
        fontSize: 16,
        marginTop: 5,
        fontWeight: '500',
    },
    userInfoContainer: {
        alignItems: 'center',
    },
    avatarLarge: {
        width: 150,
        height: 150,
        borderRadius: 75,
        backgroundColor: '#F1F5F9',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 30,
        borderWidth: 2,
        borderColor: '#D2042D',
        shadowColor: '#D2042D',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.2,
        shadowRadius: 20,
        elevation: 10,
    },
    avatarTextLarge: {
        color: '#D2042D',
        fontSize: 60,
        fontWeight: 'bold',
    },
    userNameText: {
        color: '#1E293B',
        fontSize: 32,
        fontWeight: '800',
    },
    userEmailText: {
        color: '#94A3B8',
        fontSize: 18,
        marginTop: 8,
    },
    controlsContainer: {
        width: '100%',
        alignItems: 'center',
        paddingHorizontal: 40,
    },
    secondaryControls: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        width: '100%',
        marginBottom: 50,
    },
    controlButton: {
        width: 65,
        height: 65,
        borderRadius: 32.5,
        backgroundColor: '#F1F5F9',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    endCallButton: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: '#EF4444',
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#EF4444',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.4,
        shadowRadius: 15,
        elevation: 8,
    },
});
