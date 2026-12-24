import { useCallback, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  reportFirestoreError,
} from '../firebase';
import {
  createSeedTasks,
  DEFAULT_CATEGORIES,
  DEFAULT_NOTIFICATION_LOGS,
  DEFAULT_PROFILE,
} from '../data/seedData';
import type {
  CategorySigil,
  NotificationLog,
  TaskCategory,
  TaskItem,
  TaskPriority,
  UserProfile,
} from '../types/grimoire';
import {
  calculateLevelFromXp,
  generateSafeId,
  getXpForPriority,
} from '../utils/grimoireLogic';

const LOCAL_STORAGE_KEY = 'nocturne_grimoire_v1';

interface LocalSnapshot {
  categories: TaskCategory[];
  tasks: TaskItem[];
  profile: UserProfile;
  logs: NotificationLog[];
}

function readLocalState(): LocalSnapshot {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalSnapshot>;
      if (Array.isArray(parsed.categories) && parsed.categories.length > 0 && Array.isArray(parsed.tasks)) {
        return {
          categories: parsed.categories,
          tasks: parsed.tasks.map((t) => ({
            ...t,
            links: Array.isArray(t.links) ? t.links : [],
            images: Array.isArray(t.images) ? t.images : [],
          })),
          profile: parsed.profile ?? DEFAULT_PROFILE,
          logs: Array.isArray(parsed.logs) ? parsed.logs : [],
        };
      }
    }
  } catch {
    // Fallback to clean seed data if localStorage is unavailable or corrupted
  }
  return {
    categories: DEFAULT_CATEGORIES,
    tasks: createSeedTasks(),
    profile: DEFAULT_PROFILE,
    logs: DEFAULT_NOTIFICATION_LOGS,
  };
}

function writeLocalState(snapshot: LocalSnapshot) {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val) {
    return (val as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

export function useGrimoireStore() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [loadingCloud, setLoadingCloud] = useState(false);

  const initialLocal = readLocalState();
  const [categories, setCategories] = useState<TaskCategory[]>(initialLocal.categories);
  const [tasks, setTasks] = useState<TaskItem[]>(initialLocal.tasks);
  const [profile, setProfile] = useState<UserProfile>(initialLocal.profile);
  const [logs, setLogs] = useState<NotificationLog[]>(initialLocal.logs);

  // Sync local state changes to localStorage when in guest mode
  useEffect(() => {
    if (user) return;
    writeLocalState({ categories, tasks, profile, logs });
  }, [user, categories, tasks, profile, logs]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Bootstrap and subscribe to Firestore when signed in
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid || !user) return;

    let cancelled = false;
    const unsubscribers: Array<() => void> = [];

    async function bootCloudStore(activeUid: string, activeUser: User) {
      setLoadingCloud(true);
      setCloudError(null);
      const userDocPath = `users/${activeUid}`;
      const userRef = doc(db, 'users', activeUid);

      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          // Initialize user profile and seed starter categories atomically once
          const displayName = (activeUser.displayName || activeUser.email?.split('@')[0] || 'Cazador Nocturno').slice(0, 80);
          await setDoc(userRef, {
            ownerId: activeUid,
            displayName,
            xp: 0,
            level: 1,
            telegramChatId: '',
            reminderMinutesBefore: 30,
            autoNotifyEnabled: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          const batch = writeBatch(db);
          for (const cat of DEFAULT_CATEGORIES) {
            const catRef = doc(db, 'users', activeUid, 'categories', cat.id);
            batch.set(catRef, {
              ownerId: activeUid,
              name: cat.name,
              description: cat.description,
              sigil: cat.sigil,
              color: cat.color,
              wingCode: cat.wingCode,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
      } catch (err) {
        if (!cancelled) {
          setCloudError(reportFirestoreError(err, OperationType.WRITE, userDocPath));
          setLoadingCloud(false);
        }
        return;
      }

      if (cancelled) return;

      // Subscribe to Profile
      unsubscribers.push(
        onSnapshot(
          userRef,
          (docSnap) => {
            if (!docSnap.exists()) return;
            const d = docSnap.data();
            setProfile({
              ownerId: activeUid,
              displayName: String(d.displayName || 'Cazador Nocturno'),
              xp: Number(d.xp || 0),
              level: Number(d.level || 1),
              telegramChatId: String(d.telegramChatId || ''),
              reminderMinutesBefore:
                typeof d.reminderMinutesBefore === 'number' ? d.reminderMinutesBefore : 30,
              autoNotifyEnabled: Boolean(d.autoNotifyEnabled),
              createdAt: toIsoString(d.createdAt),
              updatedAt: toIsoString(d.updatedAt),
            });
          },
          (error) => {
            if (!cancelled) {
              setCloudError(reportFirestoreError(error, OperationType.GET, userDocPath));
              setLoadingCloud(false);
            }
          }
        )
      );

      // Subscribe to Categories (bounded & owner-scoped to satisfy Query Enforcer)
      const catsPath = `users/${activeUid}/categories`;
      const catsQuery = query(
        collection(db, catsPath),
        where('ownerId', '==', activeUid),
        limit(30)
      );
      unsubscribers.push(
        onSnapshot(
          catsQuery,
          (snapshot) => {
            const nextCats: TaskCategory[] = snapshot.docs
              .map((docItem) => {
                const d = docItem.data();
                return {
                  id: docItem.id,
                  ownerId: String(d.ownerId || activeUid),
                  name: String(d.name || 'Sin nombre'),
                  description: String(d.description || ''),
                  sigil: (d.sigil as CategorySigil) || 'crest',
                  color: String(d.color || '#C8A253'),
                  wingCode: String(d.wingCode || 'ALA'),
                  createdAt: toIsoString(d.createdAt),
                  updatedAt: toIsoString(d.updatedAt),
                };
              })
              .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
            setCategories(nextCats.length > 0 ? nextCats : DEFAULT_CATEGORIES);
          },
          (error) => {
            if (!cancelled) {
              setCloudError(reportFirestoreError(error, OperationType.LIST, catsPath));
              setLoadingCloud(false);
            }
          }
        )
      );

      // Subscribe to Tasks (bounded & owner-scoped to satisfy Query Enforcer)
      const tasksPath = `users/${activeUid}/tasks`;
      const tasksQuery = query(
        collection(db, tasksPath),
        where('ownerId', '==', activeUid),
        limit(100)
      );
      unsubscribers.push(
        onSnapshot(
          tasksQuery,
          (snapshot) => {
            const nextTasks: TaskItem[] = snapshot.docs
              .map((docItem): TaskItem => {
                const d = docItem.data();
                return {
                  id: docItem.id,
                  ownerId: String(d.ownerId || activeUid),
                  entryNumber: Number(d.entryNumber || 1),
                  title: String(d.title || ''),
                  notes: String(d.notes || ''),
                  categoryId: String(d.categoryId || DEFAULT_CATEGORIES[0].id),
                  priority: (d.priority as TaskPriority) || 'media',
                  status: d.status === 'completada' ? 'completada' : 'pendiente',
                  dueAt: String(d.dueAt || ''),
                  reminderEnabled: Boolean(d.reminderEnabled),
                  notified: Boolean(d.notified),
                  xpReward: Number(d.xpReward || 65),
                  links: Array.isArray(d.links) ? d.links : [],
                  images: Array.isArray(d.images) ? d.images : [],
                  createdAt: toIsoString(d.createdAt),
                  updatedAt: toIsoString(d.updatedAt),
                };
              })
              .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
            setTasks(nextTasks);
            setLoadingCloud(false);
          },
          (error) => {
            if (!cancelled) {
              setCloudError(reportFirestoreError(error, OperationType.LIST, tasksPath));
              setLoadingCloud(false);
            }
          }
        )
      );

      // Subscribe to Notification Logs (bounded & owner-scoped)
      const logsPath = `users/${activeUid}/notifications`;
      const logsQuery = query(
        collection(db, logsPath),
        where('ownerId', '==', activeUid),
        limit(40)
      );
      unsubscribers.push(
        onSnapshot(
          logsQuery,
          (snapshot) => {
            const nextLogs: NotificationLog[] = snapshot.docs
              .map((docItem): NotificationLog => {
                const d = docItem.data();
                return {
                  id: docItem.id,
                  ownerId: String(d.ownerId || activeUid),
                  taskId: String(d.taskId || ''),
                  taskTitle: String(d.taskTitle || ''),
                  chatId: String(d.chatId || ''),
                  deliveryStatus: d.deliveryStatus === 'enviada' ? 'enviada' : 'error',
                  detail: String(d.detail || ''),
                  createdAt: toIsoString(d.createdAt),
                };
              })
              .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
            setLogs(nextLogs);
          },
          (error) => {
            if (!cancelled) {
              setCloudError(reportFirestoreError(error, OperationType.LIST, logsPath));
            }
          }
        )
      );
    }

    void bootCloudStore(uid, user);

    return () => {
      cancelled = true;
      for (const fn of unsubscribers) fn();
    };
  }, [authReady, uid, user]);

  const signInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.';
      if (msg.includes('popup-closed-by-user') || msg.includes('cancelled-popup-request')) {
        // User closed the popup intentionally
      } else if (msg.includes('popup-blocked')) {
        setAuthError('El navegador bloqueó la ventana de Google. Permite ventanas emergentes e inténtalo de nuevo.');
      } else if (msg.includes('unauthorized-domain')) {
        setAuthError('Este dominio no está autorizado para iniciar sesión con Google.');
      } else if (msg.includes('network-request-failed')) {
        setAuthError('No hubo conexión con el servicio de inicio de sesión. Intenta de nuevo.');
      } else {
        setAuthError('No se pudo iniciar sesión con Google. Inténtalo nuevamente.');
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    setCloudError(null);
    try {
      await signOut(auth);
      const local = readLocalState();
      setCategories(local.categories);
      setTasks(local.tasks);
      setProfile(local.profile);
      setLogs(local.logs);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const saveTask = useCallback(
    async (payload: {
      id?: string;
      title: string;
      notes: string;
      categoryId: string;
      priority: TaskPriority;
      dueAt: string;
      reminderEnabled: boolean;
      links: TaskItem['links'];
      images: TaskItem['images'];
    }): Promise<TaskItem> => {
      const xpReward = getXpForPriority(payload.priority);
      const nowIso = new Date().toISOString();

      if (!uid) {
        if (payload.id) {
          let updatedTask: TaskItem | null = null;
          setTasks((prev) =>
            prev.map((t) => {
              if (t.id !== payload.id) return t;
              updatedTask = {
                ...t,
                title: payload.title,
                notes: payload.notes,
                categoryId: payload.categoryId,
                priority: payload.priority,
                dueAt: payload.dueAt,
                reminderEnabled: payload.reminderEnabled,
                notified: payload.dueAt !== t.dueAt ? false : t.notified,
                xpReward,
                links: payload.links,
                images: payload.images,
                updatedAt: nowIso,
              };
              return updatedTask;
            })
          );
          return (
            updatedTask ?? {
              id: payload.id,
              ownerId: 'local',
              entryNumber: 1,
              title: payload.title,
              notes: payload.notes,
              categoryId: payload.categoryId,
              priority: payload.priority,
              status: 'pendiente',
              dueAt: payload.dueAt,
              reminderEnabled: payload.reminderEnabled,
              notified: false,
              xpReward,
              links: payload.links,
              images: payload.images,
              createdAt: nowIso,
              updatedAt: nowIso,
            }
          );
        }
        const nextEntry = tasks.reduce((max, t) => Math.max(max, t.entryNumber), 0) + 1;
        const newId = generateSafeId('task');
        const created: TaskItem = {
          id: newId,
          ownerId: 'local',
          entryNumber: nextEntry,
          title: payload.title,
          notes: payload.notes,
          categoryId: payload.categoryId,
          priority: payload.priority,
          status: 'pendiente',
          dueAt: payload.dueAt,
          reminderEnabled: payload.reminderEnabled,
          notified: false,
          xpReward,
          links: payload.links,
          images: payload.images,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setTasks((prev) => [created, ...prev]);
        return created;
      }

      if (payload.id) {
        const existingTask = tasks.find((t) => t.id === payload.id);
        const nextNotified =
          payload.dueAt !== existingTask?.dueAt ? false : (existingTask?.notified ?? false);
        const taskPath = `users/${uid}/tasks/${payload.id}`;
        try {
          await updateDoc(doc(db, 'users', uid, 'tasks', payload.id), {
            title: payload.title,
            notes: payload.notes,
            categoryId: payload.categoryId,
            priority: payload.priority,
            dueAt: payload.dueAt,
            reminderEnabled: payload.reminderEnabled,
            notified: nextNotified,
            xpReward,
            links: payload.links,
            images: payload.images,
            updatedAt: serverTimestamp(),
          });
          return {
            id: payload.id,
            ownerId: uid,
            entryNumber: existingTask?.entryNumber ?? 1,
            title: payload.title,
            notes: payload.notes,
            categoryId: payload.categoryId,
            priority: payload.priority,
            status: existingTask?.status ?? 'pendiente',
            dueAt: payload.dueAt,
            reminderEnabled: payload.reminderEnabled,
            notified: nextNotified,
            xpReward,
            links: payload.links,
            images: payload.images,
            createdAt: existingTask?.createdAt ?? nowIso,
            updatedAt: nowIso,
          };
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, taskPath);
        }
      }

      const newId = generateSafeId('task');
      const nextEntry = tasks.reduce((max, t) => Math.max(max, t.entryNumber), 0) + 1;
      const taskPath = `users/${uid}/tasks/${newId}`;
      try {
        await setDoc(doc(db, 'users', uid, 'tasks', newId), {
          ownerId: uid,
          entryNumber: nextEntry,
          title: payload.title,
          notes: payload.notes,
          categoryId: payload.categoryId,
          priority: payload.priority,
          status: 'pendiente',
          dueAt: payload.dueAt,
          reminderEnabled: payload.reminderEnabled,
          notified: false,
          xpReward,
          links: payload.links,
          images: payload.images,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return {
          id: newId,
          ownerId: uid,
          entryNumber: nextEntry,
          title: payload.title,
          notes: payload.notes,
          categoryId: payload.categoryId,
          priority: payload.priority,
          status: 'pendiente',
          dueAt: payload.dueAt,
          reminderEnabled: payload.reminderEnabled,
          notified: false,
          xpReward,
          links: payload.links,
          images: payload.images,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, taskPath);
      }
    },
    [uid, tasks]
  );

  const toggleTaskComplete = useCallback(
    async (task: TaskItem) => {
      const nextStatus = task.status === 'completada' ? 'pendiente' : 'completada';
      const nowIso = new Date().toISOString();

      if (!uid) {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === task.id ? { ...t, status: nextStatus, updatedAt: nowIso } : t
          )
        );
        return;
      }

      const taskPath = `users/${uid}/tasks/${task.id}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'tasks', task.id), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
        const nextXp = Math.max(
          0,
          profile.xp + (nextStatus === 'completada' ? task.xpReward : -task.xpReward)
        );
        const lv = calculateLevelFromXp(nextXp).level;
        await updateDoc(doc(db, 'users', uid), {
          xp: nextXp,
          level: lv,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, taskPath);
      }
    },
    [uid, profile.xp]
  );

  const markTaskNotified = useCallback(
    async (task: TaskItem) => {
      const nowIso = new Date().toISOString();
      if (!uid) {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === task.id ? { ...t, notified: true, updatedAt: nowIso } : t
          )
        );
        return;
      }
      const taskPath = `users/${uid}/tasks/${task.id}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'tasks', task.id), {
          notified: true,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, taskPath);
      }
    },
    [uid]
  );

  const deleteTask = useCallback(
    async (task: TaskItem) => {
      if (!uid) {
        setTasks((prev) => prev.filter((t) => t.id !== task.id));
        return;
      }
      const taskPath = `users/${uid}/tasks/${task.id}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'tasks', task.id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, taskPath);
      }
    },
    [uid]
  );

  const saveCategory = useCallback(
    async (payload: {
      id?: string;
      name: string;
      description: string;
      sigil: CategorySigil;
      color: string;
      wingCode: string;
    }) => {
      const nowIso = new Date().toISOString();
      if (!uid) {
        if (payload.id) {
          setCategories((prev) =>
            prev.map((c) =>
              c.id === payload.id ? { ...c, ...payload, updatedAt: nowIso } : c
            )
          );
          return;
        }
        const newCat: TaskCategory = {
          id: generateSafeId('cat'),
          ownerId: 'local',
          name: payload.name,
          description: payload.description,
          sigil: payload.sigil,
          color: payload.color,
          wingCode: payload.wingCode,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setCategories((prev) => [...prev, newCat]);
        return;
      }

      if (payload.id) {
        const path = `users/${uid}/categories/${payload.id}`;
        try {
          await updateDoc(doc(db, 'users', uid, 'categories', payload.id), {
            name: payload.name,
            description: payload.description,
            sigil: payload.sigil,
            color: payload.color,
            wingCode: payload.wingCode,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
        return;
      }

      const newId = generateSafeId('cat');
      const path = `users/${uid}/categories/${newId}`;
      try {
        await setDoc(doc(db, 'users', uid, 'categories', newId), {
          ownerId: uid,
          name: payload.name,
          description: payload.description,
          sigil: payload.sigil,
          color: payload.color,
          wingCode: payload.wingCode,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [uid]
  );

  const deleteCategory = useCallback(
    async (category: TaskCategory) => {
      if (categories.length <= 1) return;
      const fallbackCat = categories.find((c) => c.id !== category.id);

      if (!uid) {
        setCategories((prev) => prev.filter((c) => c.id !== category.id));
        if (fallbackCat) {
          setTasks((prev) =>
            prev.map((t) =>
              t.categoryId === category.id ? { ...t, categoryId: fallbackCat.id } : t
            )
          );
        }
        return;
      }

      const path = `users/${uid}/categories/${category.id}`;
      try {
        const batch = writeBatch(db);
        if (fallbackCat) {
          for (const t of tasks) {
            if (t.categoryId === category.id) {
              batch.update(doc(db, 'users', uid, 'tasks', t.id), {
                categoryId: fallbackCat.id,
                updatedAt: serverTimestamp(),
              });
            }
          }
        }
        batch.delete(doc(db, 'users', uid, 'categories', category.id));
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [uid, categories, tasks]
  );

  const saveTelegramPreferences = useCallback(
    async (prefs: {
      telegramChatId: string;
      reminderMinutesBefore: number;
      autoNotifyEnabled: boolean;
    }) => {
      const nowIso = new Date().toISOString();
      if (!uid) {
        setProfile((prev) => ({
          ...prev,
          ...prefs,
          updatedAt: nowIso,
        }));
        return;
      }
      const path = `users/${uid}`;
      try {
        await updateDoc(doc(db, 'users', uid), {
          telegramChatId: prefs.telegramChatId,
          reminderMinutesBefore: prefs.reminderMinutesBefore,
          autoNotifyEnabled: prefs.autoNotifyEnabled,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid]
  );

  const recordNotificationLog = useCallback(
    async (entry: {
      taskId: string;
      taskTitle: string;
      chatId: string;
      deliveryStatus: 'enviada' | 'error';
      detail: string;
    }) => {
      const nowIso = new Date().toISOString();
      const newId = generateSafeId('notif');
      if (!uid) {
        setLogs((prev) => [
          {
            id: newId,
            ownerId: 'local',
            ...entry,
            createdAt: nowIso,
          },
          ...prev.slice(0, 39),
        ]);
        return;
      }

      const path = `users/${uid}/notifications/${newId}`;
      try {
        await setDoc(doc(db, 'users', uid, 'notifications', newId), {
          ownerId: uid,
          taskId: entry.taskId,
          taskTitle: entry.taskTitle.slice(0, 120),
          chatId: entry.chatId || '00000',
          deliveryStatus: entry.deliveryStatus,
          detail: entry.detail.slice(0, 240),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [uid]
  );

  const clearCloudError = useCallback(() => setCloudError(null), []);

  return {
    user,
    authReady,
    authBusy,
    authError,
    cloudError,
    clearCloudError,
    loadingCloud,
    categories,
    tasks,
    profile,
    logs,
    signInWithGoogle,
    signOutUser,
    saveTask,
    toggleTaskComplete,
    markTaskNotified,
    deleteTask,
    saveCategory,
    deleteCategory,
    saveTelegramPreferences,
    recordNotificationLog,
  };
}
