export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export async function uploadFile(file) {
  if (!file?.size) throw new Error('Choose a non-empty photo or video.');
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('Choose a file no larger than 25 MB.');
  let bytes;
  try {
    bytes = await file.arrayBuffer();
  } catch {
    throw new Error('Could not read this file. Download it to your computer first, then choose it again.');
  }
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload');
    xhr.timeout = 120000;
    xhr.setRequestHeader('X-Social-Dojo', 'local');
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.onload = () => {
      let result;
      try { result = JSON.parse(xhr.responseText); }
      catch { reject(new Error('Social Dojo returned an invalid upload response. Restart the app and retry.')); return; }
      if (xhr.status < 200 || xhr.status >= 300 || !result.file_url) {
        reject(new Error(result.error || `Upload failed (HTTP ${xhr.status}).`));
        return;
      }
      resolve(result);
    };
    xhr.onerror = () => reject(new Error('Could not reach Social Dojo while uploading. Check that its local server is running, then retry.'));
    xhr.ontimeout = () => reject(new Error('The upload timed out. Check the connection and try a smaller file.'));
    xhr.onabort = () => reject(new Error('The upload was cancelled. Choose the file again to retry.'));
    xhr.send(bytes);
  });
}
