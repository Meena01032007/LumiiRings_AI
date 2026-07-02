import React, { useState } from 'react';
import { Button, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { sosService } from '../services/sosService';

const TEST_USER_ID = '00000000-0000-4000-8000-000000000001';

export default function TestScreen() {
  const [recordingUri, setRecordingUri] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [status, setStatus] = useState('Ready');

  const testSupabaseConnection = async () => {
    const { data, error } = await supabase.from('sos_alerts').select('*');
    console.log(data, error);
    setStatus(error ? `Supabase error: ${error.message}` : 'Supabase connected');
  };

  const startAudioRecording = async () => {
    try {
      await sosService.startRecording();
      setStatus('Recording audio...');
    } catch (error) {
      console.log(error);
      setStatus(error.message);
    }
  };

  const stopAudioRecording = async () => {
    try {
      const uri = await sosService.stopRecording();
      console.log('Audio saved at:', uri);
      setRecordingUri(uri);
      setStatus('Audio recording stopped');
    } catch (error) {
      console.log(error);
      setStatus(error.message);
    }
  };

  const uploadAudio = async () => {
    if (!recordingUri) {
      setStatus('Record audio before upload');
      return;
    }

    try {
      const publicUrl = await sosService.uploadAudio(recordingUri);
      console.log('Audio public URL:', publicUrl);
      setAudioUrl(publicUrl);
      setStatus('Audio uploaded to Supabase Storage');
    } catch (error) {
      console.log(error);
      setStatus(error.message);
    }
  };

  const getLocation = async () => {
    try {
      const location = await sosService.getLocation();
      console.log('Current location:', location);
      setStatus(`Location: ${location.latitude}, ${location.longitude}`);
    } catch (error) {
      console.log(error);
      setStatus(error.message);
    }
  };

  const triggerFullSos = async () => {
    try {
      // Example trusted contacts - in production this would come from user state
      const trustedContacts = [
        { name: 'Emergency Contact 1', phone: '+1234567890' },
        { name: 'Emergency Contact 2', phone: '+0987654321' },
      ];

      const result = await sosService.triggerSos({ 
        userId: TEST_USER_ID,
        trustedContacts 
      });
      console.log('SOS complete:', result);
      setAudioUrl(result.audioUrl);
      setStatus('SOS saved and alerts sent to contacts & Telegram');
    } catch (error) {
      console.log(error);
      setStatus(error.message);
    }
  };

  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 18, gap: 12 }}>
      <Text>Status: {status}</Text>
      <Text>Audio URI: {recordingUri || 'None'}</Text>
      <Text>Audio URL: {audioUrl || 'None'}</Text>

      <Button title="Test Supabase" onPress={testSupabaseConnection} />
      <Button title="Start Audio Recording" onPress={startAudioRecording} />
      <Button title="Stop Audio Recording" onPress={stopAudioRecording} />
      <Button title="Upload Audio" onPress={uploadAudio} />
      <Button title="Get Location" onPress={getLocation} />
      <Button title="Stop, Upload, Save SOS, Send Telegram" onPress={triggerFullSos} />
    </View>
  );
}
