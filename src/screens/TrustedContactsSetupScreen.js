import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { userService } from '../modules/user/userService';

export default function TrustedContactsSetupScreen({ onSetupComplete, onSkip, userId }) {
  const [contacts, setContacts] = useState([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [telegramId, setTelegramId] = useState('');
  const [relationship, setRelationship] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleAddContact = () => {
    const cleanName = name.trim();
    const cleanPhone = phone.trim();
    const cleanTelegramId = telegramId.trim();
    const cleanRelationship = relationship.trim();

    if (!cleanName || !cleanPhone) {
      Alert.alert('Missing Info', 'Please enter both a name and a phone number.');
      return;
    }

    if (contacts.some((c) => c.phone === cleanPhone)) {
      Alert.alert('Duplicate Contact', 'This phone number is already added.');
      return;
    }

    setContacts((prev) => [...prev, {
      name: cleanName,
      phone: cleanPhone,
      telegram_id: cleanTelegramId,
      relationship: cleanRelationship
    }]);
    setName('');
    setPhone('');
    setTelegramId('');
    setRelationship('');
  };

  const handleRemoveContact = (indexToRemove) => {
    setContacts((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSave = async () => {
    if (contacts.length === 0) {
      Alert.alert('No Contacts', 'Add at least one contact or choose Skip to proceed.');
      return;
    }

    setIsLoading(true);
    try {
      await userService.saveTrustedContacts(contacts, userId);
      Alert.alert('Contacts Saved', 'Your trusted safety circle has been saved!', [
        {
          text: 'Proceed to Home',
          onPress: () => {
            onSetupComplete?.();
          },
        },
      ]);
    } catch (err) {
      console.warn('Save trusted contacts error:', err);
      Alert.alert('Error', err.message || 'Failed to save trusted contacts.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.heroCard}>
        <View style={styles.heroBadge}>
          <Text style={styles.heroBadgeText}>SAFETY CIRCLE</Text>
        </View>
        <Text style={styles.heroTitle}>Add Trusted Contacts</Text>
        <Text style={styles.heroSubtitle}>
          Register contacts who should receive location alerts and surrounding audio clips during an active SOS state.
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.formCard}>
          <Text style={styles.sectionTitle}>Add a Contact</Text>

          <Text style={styles.label}>Full Name</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="John Doe"
            placeholderTextColor="#7a8aa0"
          />

          <Text style={styles.label}>Phone Number</Text>
          <TextInput
            style={styles.input}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            placeholder="+919876543210"
            placeholderTextColor="#7a8aa0"
          />

          <Text style={styles.label}>Telegram Chat ID / Username</Text>
          <TextInput
            style={styles.input}
            value={telegramId}
            onChangeText={setTelegramId}
            placeholder="e.g. 5984921811"
            placeholderTextColor="#7a8aa0"
          />

          <Text style={styles.label}>Relationship</Text>
          <TextInput
            style={styles.input}
            value={relationship}
            onChangeText={setRelationship}
            placeholder="e.g. Brother, Parent, Friend"
            placeholderTextColor="#7a8aa0"
          />

          <Pressable onPress={handleAddContact} style={styles.addButton}>
            <Text style={styles.addButtonText}>+ Add to Circle</Text>
          </Pressable>
        </View>

        {contacts.length > 0 ? (
          <View style={styles.contactsCard}>
            <Text style={styles.contactsTitle}>Your Safety Circle ({contacts.length})</Text>
            {contacts.map((contact, index) => (
              <View key={`contact-${index}`} style={styles.contactItem}>
                <View style={styles.contactInfo}>
                  <Text style={styles.contactName}>{contact.name} ({contact.relationship || 'Unspecified'})</Text>
                  <Text style={styles.contactPhone}>Phone: {contact.phone}</Text>
                  {contact.telegram_id ? (
                    <Text style={styles.contactPhone}>Telegram: {contact.telegram_id}</Text>
                  ) : null}
                </View>
                <Pressable
                  onPress={() => handleRemoveContact(index)}
                  style={styles.removeButton}
                >
                  <Text style={styles.removeButtonText}>Remove</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.actionsContainer}>
          <Pressable
            onPress={handleSave}
            style={[styles.primaryButton, contacts.length === 0 && styles.disabledButton]}
            disabled={isLoading || contacts.length === 0}
          >
            <Text style={styles.primaryText}>{isLoading ? 'Saving...' : 'Save Contacts'}</Text>
          </Pressable>

          <Pressable onPress={onSkip} style={styles.skipButton} disabled={isLoading}>
            <Text style={styles.skipButtonText}>Skip for now</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: 14,
  },
  scrollContent: {
    gap: 14,
    paddingBottom: 24,
  },
  heroCard: {
    borderRadius: 28,
    padding: 22,
    backgroundColor: '#17324d',
  },
  heroBadge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    backgroundColor: '#f4b942',
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 14,
  },
  heroBadgeText: {
    color: '#17324d',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  heroTitle: {
    color: '#fff9f2',
    fontSize: 31,
    fontWeight: '800',
  },
  heroSubtitle: {
    color: '#cfdae6',
    fontSize: 15,
    lineHeight: 22,
    marginTop: 10,
  },
  formCard: {
    borderRadius: 28,
    padding: 20,
    backgroundColor: '#fffdf9',
    borderWidth: 1,
    borderColor: '#e8dccd',
    gap: 10,
  },
  sectionTitle: {
    color: '#1f3448',
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 6,
  },
  label: {
    color: '#3c4d61',
    fontWeight: '700',
    marginTop: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: '#d6c8b8',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 13,
    backgroundColor: '#fffaf4',
    color: '#14212f',
  },
  addButton: {
    marginTop: 10,
    borderRadius: 16,
    alignItems: 'center',
    paddingVertical: 14,
    backgroundColor: '#fff4da',
    borderWidth: 1,
    borderColor: '#d5a13b',
  },
  addButtonText: {
    color: '#7f4b17',
    fontWeight: '800',
  },
  contactsCard: {
    borderRadius: 28,
    padding: 20,
    backgroundColor: '#fffdf9',
    borderWidth: 1,
    borderColor: '#e8dccd',
    gap: 10,
  },
  contactsTitle: {
    color: '#17324d',
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 6,
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 18,
    backgroundColor: '#f7efe4',
    borderWidth: 1,
    borderColor: '#e3d4c3',
  },
  contactInfo: {
    flex: 1,
    gap: 4,
  },
  contactName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1f3448',
  },
  contactPhone: {
    fontSize: 14,
    color: '#56697c',
    fontWeight: '600',
  },
  removeButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#fff0ec',
    borderWidth: 1,
    borderColor: '#f0c1b6',
  },
  removeButtonText: {
    color: '#b93d2f',
    fontWeight: '800',
    fontSize: 12,
  },
  actionsContainer: {
    gap: 10,
    marginTop: 10,
  },
  primaryButton: {
    borderRadius: 18,
    alignItems: 'center',
    paddingVertical: 16,
    backgroundColor: '#d95f43',
  },
  primaryText: {
    color: '#fff8f1',
    fontWeight: '800',
    fontSize: 15,
  },
  disabledButton: {
    backgroundColor: '#e8dccd',
  },
  skipButton: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  skipButtonText: {
    color: '#56697c',
    fontWeight: '800',
  },
});
