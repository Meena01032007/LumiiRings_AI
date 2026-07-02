import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { userService } from '../modules/user/userService';

const emptyContactForm = {
  name: '',
  phone: '',
  telegram_id: '',
  relationship: '',
};

export default function ProfileScreen({ onLogout }) {
  const [profile, setProfile] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingContact, setSavingContact] = useState(false);
  const [contactModalVisible, setContactModalVisible] = useState(false);
  const [contactForm, setContactForm] = useState(emptyContactForm);

  const fetchProfileAndContacts = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);

    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;

      const user = authData?.user;
      if (!user) {
        throw new Error('No authenticated user found.');
      }

      const { data: profileRow, error: profileError } = await supabase
        .from('profiles')
        .select('username, phone, telegram_chat_id')
        .eq('id', user.id)
        .maybeSingle();

      if (profileError) throw profileError;

      const resolvedProfile = {
        id: user.id,
        username: profileRow?.username || user.user_metadata?.username || 'Not set',
        email: user.email || 'Not available',
        phone: profileRow?.phone || user.user_metadata?.phone || 'Not set',
        telegram_chat_id: profileRow?.telegram_chat_id || 'Not set',
      };

      const { data: contactsRows, error: contactsError } = await supabase
        .from('trusted_contacts')
        .select('id, user_id, name, phone, telegram_id, relationship, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (contactsError) throw contactsError;

      setProfile(resolvedProfile);
      setContacts(contactsRows || []);

      await userService.saveLocalProfile({
        userId: user.id,
        userName: resolvedProfile.username,
        userPhone: resolvedProfile.phone,
        email: resolvedProfile.email,
        contacts: contactsRows || [],
      });
    } catch (err) {
      console.error('[Profile] Failed to load profile:', err);
      Alert.alert('Load failed', err.message || 'Could not load profile details.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchProfileAndContacts();
  }, [fetchProfileAndContacts]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchProfileAndContacts({ silent: true });
  };

  const updateContactForm = (field, value) => {
    setContactForm((prev) => ({ ...prev, [field]: value }));
  };

  const resetContactModal = () => {
    setContactForm(emptyContactForm);
    setContactModalVisible(false);
  };

  const handleAddContact = async () => {
    const name = contactForm.name.trim();
    const phone = contactForm.phone.trim();
    const telegramId = contactForm.telegram_id.trim();
    const relationship = contactForm.relationship?.trim() || '';

    if (!profile?.id) {
      Alert.alert('Profile unavailable', 'User profile is still loading.');
      return;
    }

    if (!name || !phone || !telegramId) {
      Alert.alert('Missing details', 'Enter name, phone number, and Telegram Chat ID.');
      return;
    }

    setSavingContact(true);
    try {
      const payload = {
        user_id: profile.id,
        name,
        phone,
        telegram_id: telegramId,
        relationship: relationship || null,
      };

      const { data, error } = await supabase
        .from('trusted_contacts')
        .insert(payload)
        .select('id, user_id, name, phone, telegram_id, relationship, created_at')
        .single();

      if (error) throw error;

      setContacts((prev) => [data, ...prev]);
      resetContactModal();
    } catch (err) {
      console.error('[Profile] Failed to save trusted contact:', err);
      Alert.alert('Save failed', err.message || 'Could not save trusted contact.');
    } finally {
      setSavingContact(false);
    }
  };

  const handleDeleteContact = (contact) => {
    Alert.alert('Delete contact?', `Remove ${contact.name} from trusted contacts?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            const { error } = await supabase
              .from('trusted_contacts')
              .delete()
              .eq('id', contact.id)
              .eq('user_id', profile.id);

            if (error) throw error;
            setContacts((prev) => prev.filter((item) => item.id !== contact.id));
          } catch (err) {
            console.error('[Profile] Failed to delete trusted contact:', err);
            Alert.alert('Delete failed', err.message || 'Could not delete trusted contact.');
          }
        },
      },
    ]);
  };

  const handleLogout = () => {
    Alert.alert('Log out?', 'You will need to authenticate again before opening the dashboard.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: async () => {
          try {
            await userService.logout();
            onLogout?.();
          } catch (err) {
            console.error('[Profile] Logout failed:', err);
            Alert.alert('Logout failed', 'Could not clear this session.');
          }
        },
      },
    ]);
  };

  const renderContact = ({ item }) => (
    <View style={styles.contactCard}>
      <View style={styles.contactAvatar}>
        <Ionicons name="person" size={18} color="#13594b" />
      </View>
      <View style={styles.contactInfo}>
        <Text style={styles.contactName}>{item.name}</Text>
        {item.relationship ? <Text style={styles.contactDetail}>Relationship: {item.relationship}</Text> : null}
        <Text style={styles.contactDetail}>Phone: {item.phone}</Text>
        <Text style={styles.contactDetail}>Telegram: {item.telegram_id}</Text>
      </View>
      <Pressable
        onPress={() => handleDeleteContact(item)}
        style={styles.deleteButton}
        hitSlop={8}
      >
        <Ionicons name="trash-outline" size={18} color="#af3a2c" />
      </Pressable>
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loader}>
          <ActivityIndicator size="large" color="#0f7664" />
          <Text style={styles.loaderText}>Loading profile</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
      >
        <View style={styles.profileCard}>
          <View style={styles.profileHeader}>
            <View style={styles.profileIcon}>
              <Ionicons name="person-circle-outline" size={34} color="#0f7664" />
            </View>
            <View>
              <Text style={styles.profileTitle}>Profile</Text>
              <Text style={styles.profileSubtitle}>LumiiRing account details</Text>
            </View>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Username</Text>
            <Text style={styles.infoValue}>{profile?.username}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Email ID</Text>
            <Text style={styles.infoValue}>{profile?.email}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Phone number</Text>
            <Text style={styles.infoValue}>{profile?.phone}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Telegram Chat ID</Text>
            <Text style={styles.infoValue}>{profile?.telegram_chat_id}</Text>
          </View>
        </View>

        <View style={styles.contactsSection}>
          <View style={styles.contactsHeader}>
            <View>
              <Text style={styles.sectionTitle}>Trusted Contacts</Text>
              <Text style={styles.sectionSubtitle}>
                People who receive emergency alerts.
              </Text>
            </View>
            <Pressable
              onPress={() => setContactModalVisible(true)}
              style={styles.plusButton}
              hitSlop={8}
            >
              <Ionicons name="add" size={24} color="#FFFFFF" />
            </Pressable>
          </View>

          {contacts.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="people-outline" size={28} color="#8aa09a" />
              <Text style={styles.emptyText}>No trusted contacts yet.</Text>
            </View>
          ) : (
            <FlatList
              data={contacts}
              keyExtractor={(item) => String(item.id)}
              renderItem={renderContact}
              scrollEnabled={false}
              ItemSeparatorComponent={() => <View style={styles.contactGap} />}
            />
          )}
        </View>

        <Pressable onPress={handleLogout} style={styles.logoutButton}>
          <Ionicons name="log-out-outline" size={19} color="#a93628" />
          <Text style={styles.logoutText}>Log Out</Text>
        </Pressable>
      </ScrollView>

      <Modal
        transparent
        visible={contactModalVisible}
        animationType="slide"
        onRequestClose={resetContactModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.bottomSheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Add trusted contact</Text>
              <Pressable onPress={resetContactModal} hitSlop={8}>
                <Ionicons name="close" size={22} color="#314745" />
              </Pressable>
            </View>

            <Text style={styles.inputLabel}>Name</Text>
            <TextInput
              value={contactForm.name}
              onChangeText={(value) => updateContactForm('name', value)}
              placeholder="Contact name"
              placeholderTextColor="#7b849a"
              style={styles.input}
            />

            <Text style={styles.inputLabel}>Phone number</Text>
            <TextInput
              value={contactForm.phone}
              onChangeText={(value) => updateContactForm('phone', value)}
              placeholder="+919876543210"
              placeholderTextColor="#7b849a"
              keyboardType="phone-pad"
              style={styles.input}
            />

            <Text style={styles.inputLabel}>Telegram Chat ID</Text>
            <TextInput
              value={contactForm.telegram_id}
              onChangeText={(value) => updateContactForm('telegram_id', value)}
              placeholder="5984921811"
              placeholderTextColor="#7b849a"
              keyboardType="number-pad"
              style={styles.input}
            />

            <Text style={styles.inputLabel}>Relationship</Text>
            <TextInput
              value={contactForm.relationship}
              onChangeText={(value) => updateContactForm('relationship', value)}
              placeholder="e.g. Father, Sister, Friend"
              placeholderTextColor="#7b849a"
              style={styles.input}
            />

            <Pressable
              onPress={handleAddContact}
              style={[styles.saveButton, savingContact && styles.disabledButton]}
              disabled={savingContact}
            >
              {savingContact ? (
                <ActivityIndicator color="#f6fffb" />
              ) : (
                <Text style={styles.saveButtonText}>Save Contact</Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#eef3f1',
  },
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loaderText: {
    color: '#627472',
    fontWeight: '700',
  },
  container: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 34,
    gap: 16,
  },
  profileCard: {
    borderRadius: 26,
    padding: 18,
    backgroundColor: '#fcfffd',
    borderWidth: 1,
    borderColor: '#d7e5e0',
    gap: 12,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 4,
  },
  profileIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#d7f0e7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileTitle: {
    color: '#183633',
    fontSize: 22,
    fontWeight: '800',
  },
  profileSubtitle: {
    color: '#627472',
    marginTop: 2,
  },
  infoRow: {
    borderRadius: 16,
    padding: 13,
    backgroundColor: '#f4f8f6',
  },
  infoLabel: {
    color: '#627472',
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  infoValue: {
    marginTop: 5,
    color: '#15211f',
    fontSize: 15,
    fontWeight: '700',
  },
  contactsSection: {
    borderRadius: 26,
    padding: 18,
    backgroundColor: '#fcfffd',
    borderWidth: 1,
    borderColor: '#d7e5e0',
  },
  contactsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  sectionTitle: {
    color: '#183633',
    fontSize: 22,
    fontWeight: '800',
  },
  sectionSubtitle: {
    color: '#627472',
    marginTop: 4,
  },
  plusButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#0f7664',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    borderRadius: 18,
    padding: 18,
    alignItems: 'center',
    backgroundColor: '#f4f8f6',
    gap: 8,
  },
  emptyText: {
    color: '#627472',
    fontWeight: '700',
  },
  contactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    padding: 14,
    backgroundColor: '#f4f8f6',
    gap: 12,
  },
  contactAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#d7f0e7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactInfo: {
    flex: 1,
    gap: 3,
  },
  contactName: {
    color: '#183633',
    fontSize: 16,
    fontWeight: '800',
  },
  contactDetail: {
    color: '#627472',
    fontWeight: '600',
  },
  deleteButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffe6e0',
  },
  contactGap: {
    height: 10,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 20,
    paddingVertical: 16,
    backgroundColor: '#ffe6e0',
    borderWidth: 1,
    borderColor: '#f0b8ad',
  },
  logoutText: {
    color: '#a93628',
    fontWeight: '800',
    fontSize: 15,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.28)',
  },
  bottomSheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 20,
    paddingBottom: 26,
    backgroundColor: '#fcfffd',
    gap: 10,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  sheetTitle: {
    color: '#183633',
    fontSize: 20,
    fontWeight: '800',
  },
  inputLabel: {
    color: '#314745',
    fontWeight: '800',
    marginTop: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: '#cdd9d4',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 13,
    backgroundColor: '#f8fbfa',
    color: '#15211f',
  },
  saveButton: {
    marginTop: 10,
    borderRadius: 18,
    alignItems: 'center',
    paddingVertical: 15,
    backgroundColor: '#0f7664',
  },
  disabledButton: {
    opacity: 0.7,
  },
  saveButtonText: {
    color: '#f6fffb',
    fontWeight: '800',
    fontSize: 15,
  },
});
