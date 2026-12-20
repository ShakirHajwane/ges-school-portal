import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from "firebase/storage";
import { storage } from "../firebase";

/**
 * Uploads a file to Firebase Storage and resolves with its public download URL.
 */
export function uploadFile(path, file, onProgress) {
  return new Promise((resolve, reject) => {
    const storageRef = ref(storage, path);
    const task = uploadBytesResumable(storageRef, file);
    task.on(
      "state_changed",
      (snap) => {
        if (onProgress) onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
      },
      (err) => reject(err),
      async () => {
        const url = await getDownloadURL(task.snapshot.ref);
        resolve(url);
      }
    );
  });
}

export function validateImageFile(file, maxSizeMB = 3) {
  if (!file.type.startsWith("image/")) return "Please choose an image file.";
  if (file.size > maxSizeMB * 1024 * 1024) return `Image must be under ${maxSizeMB}MB.`;
  return null;
}

/**
 * Deletes a file from Firebase Storage given its full URL or storage path.
 */
export async function deleteFileFromStorage(pathOrUrl) {
  if (!pathOrUrl) return;
  try {
    const fileRef = ref(storage, pathOrUrl);
    await deleteObject(fileRef);
  } catch (err) {
    // Gracefully handle already-deleted or non-existent files
    console.warn("Storage deletion warning:", err.message);
  }
}