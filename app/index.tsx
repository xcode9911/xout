import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { Dimensions, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width, height } = Dimensions.get('window');

export default function LandingPage() {
    const router = useRouter();

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar style="dark" />
            <View style={styles.content}>
                <View style={styles.logoContainer}>

                    <Image
                        source={require('../assets/images/logo.png')}
                        style={styles.logoImage}
                        resizeMode="contain"
                    />

                    <Text style={styles.appName}>Xout Call</Text>
                    <Text style={styles.tagline}>Connect instantly, anywhere.</Text>
                </View>

                <View style={styles.footer}>
                    <TouchableOpacity
                        style={styles.button}
                        activeOpacity={0.8}
                        onPress={() => router.push('/login')}
                    >
                        <Text style={styles.buttonText}>Get Started</Text>
                    </TouchableOpacity>
                    <Text style={styles.footerNote}>Experience crystal clear communication</Text>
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
        paddingHorizontal: 30,
        paddingVertical: 60,
    },
    logoContainer: {
        alignItems: 'center',
        marginTop: height * 0.1,
    },
    logoCircle: {
        width: 100,
        height: 100,
        borderRadius: 50,
        backgroundColor: '#D2042D', // Cherry Red
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 20,
        shadowColor: '#D2042D',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.3,
        shadowRadius: 20,
        elevation: 5,
    },
    logoImage: {
        width: 150,
        height: 150,
        marginBottom: 20,
    },
    appName: {
        fontSize: 42,
        fontWeight: '900',
        color: '#1E293B',
        letterSpacing: 1.5,
    },
    tagline: {
        fontSize: 18,
        color: '#94A3B8',
        marginTop: 10,
        textAlign: 'center',
        fontWeight: '500',
    },
    footer: {
        marginBottom: 40,
        alignItems: 'center',
    },
    button: {
        backgroundColor: '#D2042D',
        width: '100%',
        height: 65,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#D2042D',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.4,
        shadowRadius: 15,
        elevation: 5,
    },
    buttonText: {
        color: '#FFFFFF',
        fontSize: 20,
        fontWeight: '700',
        letterSpacing: 0.5,
    },
    footerNote: {
        color: '#64748B',
        marginTop: 20,
        fontSize: 14,
        fontWeight: '500',
    }
});
