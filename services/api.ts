import AsyncStorage from '@react-native-async-storage/async-storage';

const BASE_URL = 'http://192.168.1.200:8000'; // Update this to your local IP for physical devices

export const api = {
    async register(data: any) {
        const response = await fetch(`${BASE_URL}/api/users/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
        });
        return response.json();
    },

    async login(data: any) {
        try {
            console.log('API: Sending login request to:', `${BASE_URL}/api/users/login`);
            const response = await fetch(`${BASE_URL}/api/users/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            });

            console.log('API: Response status:', response.status);

            if (!response.ok) {
                const errorText = await response.text();
                console.error('API: Error response:', errorText);
                throw new Error(`Server error: ${response.status}`);
            }

            const result = await response.json();
            console.log('API: Login result:', result);

            if (result.token) {
                await AsyncStorage.setItem('userToken', result.token);
                await AsyncStorage.setItem('userData', JSON.stringify(result));
            }
            return result;
        } catch (error) {
            console.error('API: Login exception:', error);
            throw error;
        }
    },

    async getAllUsers() {
        const token = await AsyncStorage.getItem('userToken');
        const response = await fetch(`${BASE_URL}/api/users`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
        });
        return response.json();
    },

    async logout() {
        await AsyncStorage.removeItem('userToken');
        await AsyncStorage.removeItem('userData');
    }
};
