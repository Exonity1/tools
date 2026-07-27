const fileInput = document.querySelector("#fileInput");
const dropZone = document.querySelector("#dropZone");
const fileCard = document.querySelector("#fileCard");
const fileName = document.querySelector("#fileName");
const fileMeta = document.querySelector("#fileMeta");
const clearFileBtn = document.querySelector("#clearFileBtn");
const bitrateSelect = document.querySelector("#bitrateSelect");
const convertBtn = document.querySelector("#convertBtn");
const resetBtn = document.querySelector("#resetBtn");
const statusText = document.querySelector("#statusText");
const progressText = document.querySelector("#progressText");
const progressBar = document.querySelector("#progressBar");
const downloadLink = document.querySelector("#downloadLink");
const progressArea = document.querySelector(".progress-area");

let selectedFile = null;
let downloadUrl = "";
let isBusy = false;

const AudioContextClass = window.AudioContext || window.webkitAudioContext;

function refreshIcons() {
  if (window.lucide) {
    window.lucide.createIcons({ strokeWidth: 1.8 });
  }
}

function setStatus(message, isError = false) {
  statusText.textContent = message;
  progressArea.classList.toggle("is-error", isError);
}

function setProgress(value) {
  const safeValue = Math.max(0, Math.min(100, Math.round(value)));
  progressBar.style.width = `${safeValue}%`;
  progressText.textContent = `${safeValue}%`;
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 MB";
  }

  const units = ["B", "KB", "MB", "GB"];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exponent);
  return `${value.toFixed(value >= 10 || exponent === 0 ? 0 : 1)} ${units[exponent]}`;
}

function cleanBaseName(name) {
  return name
    .replace(/\.[^.]+$/, "")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .trim() || "audio";
}

function revokeDownload() {
  if (downloadUrl) {
    URL.revokeObjectURL(downloadUrl);
    downloadUrl = "";
  }

  downloadLink.hidden = true;
  downloadLink.removeAttribute("href");
}

function setBusy(nextBusy) {
  isBusy = nextBusy;
  convertBtn.disabled = nextBusy || !selectedFile;
  clearFileBtn.disabled = nextBusy;
  resetBtn.disabled = nextBusy || (!selectedFile && !downloadUrl);
  bitrateSelect.disabled = nextBusy;
  dropZone.classList.toggle("is-disabled", nextBusy);
}

function resetAll() {
  selectedFile = null;
  fileInput.value = "";
  fileCard.hidden = true;
  revokeDownload();
  setProgress(0);
  setStatus("Bereit");
  convertBtn.disabled = true;
  clearFileBtn.disabled = true;
  resetBtn.disabled = true;
}

function pickFile(file) {
  if (!file) {
    return;
  }

  const looksLikeMp4 = file.type === "video/mp4" || file.name.toLowerCase().endsWith(".mp4");
  if (!looksLikeMp4) {
    resetAll();
    setStatus("Bitte eine MP4-Datei waehlen.", true);
    return;
  }

  selectedFile = file;
  fileName.textContent = file.name;
  fileMeta.textContent = `${formatBytes(file.size)} - MP4`;
  fileCard.hidden = false;
  revokeDownload();
  setProgress(0);
  setStatus("Bereit");
  convertBtn.disabled = false;
  clearFileBtn.disabled = false;
  resetBtn.disabled = false;
}

function decodeAudioData(context, buffer) {
  return new Promise((resolve, reject) => {
    const result = context.decodeAudioData(buffer, resolve, reject);
    if (result && typeof result.then === "function") {
      result.then(resolve).catch(reject);
    }
  });
}

function floatToInt16(channelData, start, length) {
  const output = new Int16Array(length);

  for (let index = 0; index < length; index += 1) {
    const sample = Math.max(-1, Math.min(1, channelData[start + index] || 0));
    output[index] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }

  return output;
}

function nextFrame() {
  return new Promise((resolve) => {
    requestAnimationFrame(resolve);
  });
}

async function encodeMp3(audioBuffer, bitrate) {
  const channelCount = Math.min(2, audioBuffer.numberOfChannels);
  if (channelCount === 0) {
    throw new Error("Keine Audiospur gefunden.");
  }

  const leftChannel = audioBuffer.getChannelData(0);
  const rightChannel = channelCount > 1 ? audioBuffer.getChannelData(1) : null;
  const encoder = new lamejs.Mp3Encoder(channelCount, audioBuffer.sampleRate, bitrate);
  const blockSize = 1152;
  const chunks = [];

  for (let start = 0; start < audioBuffer.length; start += blockSize) {
    const length = Math.min(blockSize, audioBuffer.length - start);
    const left = floatToInt16(leftChannel, start, length);
    const buffer = rightChannel
      ? encoder.encodeBuffer(left, floatToInt16(rightChannel, start, length))
      : encoder.encodeBuffer(left);

    if (buffer.length > 0) {
      chunks.push(buffer);
    }

    if (start % (blockSize * 18) === 0) {
      setProgress(35 + (start / audioBuffer.length) * 60);
      await nextFrame();
    }
  }

  const finalBuffer = encoder.flush();
  if (finalBuffer.length > 0) {
    chunks.push(finalBuffer);
  }

  return new Blob(chunks, { type: "audio/mpeg" });
}

async function convertSelectedFile() {
  if (!selectedFile || isBusy) {
    return;
  }

  if (!AudioContextClass) {
    setStatus("Audio-Decoding wird von diesem Browser nicht unterstuetzt.", true);
    return;
  }

  if (!window.lamejs) {
    setStatus("MP3-Encoder konnte nicht geladen werden.", true);
    return;
  }

  setBusy(true);
  revokeDownload();
  setProgress(4);

  let context;
  try {
    setStatus("Datei wird gelesen");
    const arrayBuffer = await selectedFile.arrayBuffer();
    setProgress(18);

    setStatus("Audio wird decodiert");
    context = new AudioContextClass();
    const audioBuffer = await decodeAudioData(context, arrayBuffer);
    setProgress(35);

    setStatus("MP3 wird erzeugt");
    const bitrate = Number.parseInt(bitrateSelect.value, 10);
    const mp3Blob = await encodeMp3(audioBuffer, bitrate);

    downloadUrl = URL.createObjectURL(mp3Blob);
    downloadLink.href = downloadUrl;
    downloadLink.download = `${cleanBaseName(selectedFile.name)}.mp3`;
    downloadLink.hidden = false;

    setProgress(100);
    setStatus("Fertig");
  } catch (error) {
    setProgress(0);
    setStatus(error.message || "Konvertierung fehlgeschlagen.", true);
  } finally {
    if (context && typeof context.close === "function") {
      await context.close().catch(() => {});
    }
    setBusy(false);
    refreshIcons();
  }
}

["dragenter", "dragover"].forEach((eventName) => {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    if (!isBusy) {
      dropZone.classList.add("is-dragging");
    }
  });
});

["dragleave", "drop"].forEach((eventName) => {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.remove("is-dragging");
  });
});

dropZone.addEventListener("drop", (event) => {
  if (isBusy) {
    return;
  }
  pickFile(event.dataTransfer.files[0]);
});

fileInput.addEventListener("change", () => {
  pickFile(fileInput.files[0]);
});

clearFileBtn.addEventListener("click", resetAll);
resetBtn.addEventListener("click", resetAll);
convertBtn.addEventListener("click", convertSelectedFile);

window.addEventListener("beforeunload", revokeDownload);
refreshIcons();
