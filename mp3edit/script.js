// --- UI Elements ---
const dropZone = document.getElementById("drop-zone");
const fileInput = document.getElementById("file-input");
const appDashboard = document.getElementById("app-dashboard");
const changeFileBtn = document.getElementById("change-file-btn");
const resetEditsBtn = document.getElementById("reset-edits-btn");
const loadedFileName = document.getElementById("loaded-file-name");
const audioDurationBadge = document.getElementById("audio-duration-badge");
const waveformLoader = document.getElementById("waveform-loader");

// Playback Elements
const playBtn = document.getElementById("play-btn");
const stopBtn = document.getElementById("stop-btn");
const loopBtn = document.getElementById("loop-btn");
const zoomSlider = document.getElementById("zoom-slider");

// Selection Time Badges
const timeCurrent = document.getElementById("time-current");
const timeStart = document.getElementById("time-start");
const timeEnd = document.getElementById("time-end");
const timeLength = document.getElementById("time-length");

// Audio Effects
const fadeInInput = document.getElementById("fade-in-input");
const fadeOutInput = document.getElementById("fade-out-input");
const volumeSlider = document.getElementById("volume-slider");
const volumeVal = document.getElementById("volume-val");
const speedSlider = document.getElementById("speed-slider");
const speedVal = document.getElementById("speed-val");
const bakeSpeedCheckbox = document.getElementById("bake-speed-checkbox");

// Cutting Actions
const btnTrim = document.getElementById("btn-trim");
const btnCut = document.getElementById("btn-cut");

// ID3 Form Elements
const tagForm = document.getElementById("tag-form");
const titleInput = document.getElementById("title");
const artistInput = document.getElementById("artist");
const albumInput = document.getElementById("album");
const yearInput = document.getElementById("year");
const trackInput = document.getElementById("track");
const genreInput = document.getElementById("genre");
const commentInput = document.getElementById("comment");

// Cover Art Elements
const coverArtDropZone = document.getElementById("cover-art-drop-zone");
const coverPreview = document.getElementById("cover-preview");
const coverInput = document.getElementById("cover-input");
const uploadCoverBtn = document.getElementById("upload-cover-btn");
const removeCoverBtn = document.getElementById("remove-cover-btn");

// Progress Modal
const progressOverlay = document.getElementById("progress-overlay");
const progressRingBar = document.getElementById("progress-ring-bar");
const progressPercent = document.getElementById("progress-percent");
const progressTitle = document.getElementById("progress-title");
const progressStatus = document.getElementById("progress-status");
const cancelRenderBtn = document.getElementById("cancel-render-btn");
const progressCancelContainer = document.getElementById("progress-cancel-container");

// --- Global Audio State ---
let audioCtx = null;
let originalAudioBuffer = null; // Stored pristine audio buffer
let currentAudioBuffer = null;  // Audio buffer with current cuts/trims
let originalFileName = "";
let originalFileBytes = null;   // To load initial ID3 tags
let wavesurfer = null;
let wsRegions = null;
let activeRegion = null;
let isLooping = false;

// Cover Art State
let coverArtBuffer = null; // ArrayBuffer of current cover art
let coverArtType = "";     // MIME type of current cover art
const defaultCoverArt = `data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300' viewBox='0 0 100 100'><rect width='100' height='100' fill='%23111' /><circle cx='50' cy='50' r='15' fill='none' stroke='%23333' stroke-width='2' /><circle cx='50' cy='50' r='5' fill='%23333' /><path d='M30,80 Q50,60 70,80' stroke='%23333' stroke-width='2' fill='none' /></svg>`;

// Web Worker State
let currentWorker = null;

// --- Inline Web Worker Script ---
const workerCode = `
  importScripts('https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js');

  self.onmessage = function(e) {
    if (e.data.type === 'start') {
      const { left, right, sampleRate, kbps } = e.data;
      const channels = right ? 2 : 1;
      const mp3encoder = new lamejs.Mp3Encoder(channels, sampleRate, kbps);
      const mp3Data = [];

      const sampleBlockSize = 1152;
      const totalSamples = left.length;
      let offset = 0;

      while (offset < totalSamples) {
        const chunkLength = Math.min(sampleBlockSize, totalSamples - offset);
        
        const leftChunk = left.subarray(offset, offset + chunkLength);
        const rightChunk = channels === 2 ? right.subarray(offset, offset + chunkLength) : null;

        const leftInt16 = new Int16Array(chunkLength);
        const rightInt16 = channels === 2 ? new Int16Array(chunkLength) : null;

        for (let i = 0; i < chunkLength; i++) {
          let lVal = leftChunk[i];
          if (lVal > 1) lVal = 1;
          else if (lVal < -1) lVal = -1;
          leftInt16[i] = lVal < 0 ? lVal * 32768 : lVal * 32767;

          if (channels === 2) {
            let rVal = rightChunk[i];
            if (rVal > 1) rVal = 1;
            else if (rVal < -1) rVal = -1;
            rightInt16[i] = rVal < 0 ? rVal * 32768 : rVal * 32767;
          }
        }

        let mp3buf;
        if (channels === 2) {
          mp3buf = mp3encoder.encodeBuffer(leftInt16, rightInt16);
        } else {
          mp3buf = mp3encoder.encodeBuffer(leftInt16);
        }

        if (mp3buf.length > 0) {
          mp3Data.push(mp3buf);
        }

        offset += chunkLength;
        
        // Throttled progress updates
        if (offset % (sampleBlockSize * 10) === 0 || offset >= totalSamples) {
          const progress = Math.round((offset / totalSamples) * 100);
          self.postMessage({ type: 'progress', progress: progress });
        }
      }

      const tail = mp3encoder.flush();
      if (tail.length > 0) {
        mp3Data.push(tail);
      }

      // Combine MP3 buffers
      const totalLength = mp3Data.reduce((acc, val) => acc + val.length, 0);
      const result = new Uint8Array(totalLength);
      let resultOffset = 0;
      for (let i = 0; i < mp3Data.length; i++) {
        result.set(mp3Data[i], resultOffset);
        resultOffset += mp3Data[i].length;
      }

      self.postMessage({ type: 'done', buffer: result.buffer }, [result.buffer]);
    }
  };
`;

const workerBlob = new Blob([workerCode], { type: 'application/javascript' });
const workerUrl = URL.createObjectURL(workerBlob);

// --- Initialization & Event Listeners ---

// File Loading Events
dropZone.addEventListener("click", () => fileInput.click());
dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropZone.classList.add("dragover");
});
dropZone.addEventListener("dragleave", () => {
  dropZone.classList.remove("dragover");
});
dropZone.addEventListener("drop", async (e) => {
  e.preventDefault();
  dropZone.classList.remove("dragover");
  const file = e.dataTransfer.files[0];
  if (file) await handleFile(file);
});
fileInput.addEventListener("change", async () => {
  if (fileInput.files.length) {
    await handleFile(fileInput.files[0]);
  }
});

changeFileBtn.addEventListener("click", () => {
  // Revert UI to drop zone
  appDashboard.style.display = "none";
  dropZone.style.display = "flex";
  fileInput.value = "";
  if (wavesurfer) {
    wavesurfer.destroy();
    wavesurfer = null;
  }
  originalAudioBuffer = null;
  currentAudioBuffer = null;
});

resetEditsBtn.addEventListener("click", () => {
  if (!originalAudioBuffer) return;
  if (confirm("Are you sure you want to revert all audio cuts and trims to the original file?")) {
    loadBufferIntoEditor(originalAudioBuffer);
    resetEditsBtn.style.display = "none";
  }
});

// --- Waveform Control Events ---
playBtn.addEventListener("click", () => {
  if (wavesurfer) wavesurfer.playPause();
});
stopBtn.addEventListener("click", () => {
  if (wavesurfer) {
    wavesurfer.stop();
    playBtn.innerHTML = '<i class="fa-solid fa-play"></i>';
  }
});
loopBtn.addEventListener("click", () => {
  isLooping = !isLooping;
  loopBtn.classList.toggle("active", isLooping);
});
zoomSlider.addEventListener("input", (e) => {
  if (wavesurfer) {
    wavesurfer.zoom(Number(e.target.value));
  }
});

// Play/Pause via Spacebar
document.addEventListener("keydown", (e) => {
  if (e.code === "Space" && document.activeElement.tagName !== "INPUT") {
    e.preventDefault();
    if (wavesurfer) wavesurfer.playPause();
  }
});

// Speed & Volume slider callbacks
volumeSlider.addEventListener("input", (e) => {
  const val = e.target.value;
  volumeVal.textContent = `${val}%`;
  if (wavesurfer) {
    wavesurfer.setVolume(val / 100);
  }
});

speedSlider.addEventListener("input", (e) => {
  const val = (e.target.value / 100).toFixed(2);
  speedVal.textContent = `${val}x`;
  if (wavesurfer) {
    wavesurfer.setPlaybackRate(val);
  }
});

// --- Cover Art Upload Events ---
coverArtDropZone.addEventListener("click", () => coverInput.click());
coverArtDropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  coverArtDropZone.classList.add("dragover");
});
coverArtDropZone.addEventListener("dragleave", () => {
  coverArtDropZone.classList.remove("dragover");
});
coverArtDropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  coverArtDropZone.classList.remove("dragover");
  const file = e.dataTransfer.files[0];
  if (file) handleCoverImageFile(file);
});
coverInput.addEventListener("change", () => {
  if (coverInput.files.length) {
    handleCoverImageFile(coverInput.files[0]);
  }
});
uploadCoverBtn.addEventListener("click", () => coverInput.click());
removeCoverBtn.addEventListener("click", () => {
  resetCoverArtToDefault();
});

// --- Cutting & Splicing Button Events ---
btnTrim.addEventListener("click", () => {
  if (!activeRegion) return alert("Please select a region on the waveform first.");
  applyAudioEdit("trim");
});

btnCut.addEventListener("click", () => {
  if (!activeRegion) return alert("Please select a region on the waveform first.");
  applyAudioEdit("cut");
});

// --- File Import Handling ---
async function handleFile(file) {
  if (!file.name.endsWith(".mp3")) {
    return alert("Please select a valid MP3 file.");
  }
  originalFileName = file.name;
  loadedFileName.textContent = file.name;

  // Show dashboard, hide drop zone
  dropZone.style.display = "none";
  appDashboard.style.display = "grid";
  waveformLoader.style.display = "flex";
  resetEditsBtn.style.display = "none";

  // Initialize AudioContext
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }

  try {
    // 1. Read existing ID3 Tags in parallel
    readID3Tags(file);

    // 2. Decode MP3 to raw PCM AudioBuffer
    const arrayBuffer = await file.arrayBuffer();
    // Cache original bytes for tag-writer fallback
    originalFileBytes = arrayBuffer.slice(0);
    
    const decodedBuffer = await audioCtx.decodeAudioData(arrayBuffer);
    originalAudioBuffer = decodedBuffer;
    
    // Load buffer into editor
    loadBufferIntoEditor(decodedBuffer);
  } catch (error) {
    console.error("Error decoding/loading audio file:", error);
    alert("Error loading audio file. The file might be corrupted or in an unsupported codec.");
    changeFileBtn.click();
  }
}

// Read ID3 Tags using jsmediatags
function readID3Tags(file) {
  window.jsmediatags.read(file, {
    onSuccess: function(tag) {
      const tags = tag.tags;
      
      // Populate fields
      titleInput.value = tags.title || "";
      artistInput.value = tags.artist || "";
      albumInput.value = tags.album || "";
      yearInput.value = tags.year || "";
      trackInput.value = tags.track || "";
      genreInput.value = tags.genre || "";
      commentInput.value = (tags.comment && tags.comment.text) ? tags.comment.text : (tags.comment || "");

      // Handle picture if present
      if (tags.picture) {
        const pic = tags.picture;
        const byteTypedArray = new Uint8Array(pic.data);
        const blob = new Blob([byteTypedArray], { type: pic.format });
        
        coverPreview.src = URL.createObjectURL(blob);
        coverArtBuffer = byteTypedArray.buffer;
        coverArtType = pic.format;
        removeCoverBtn.style.display = "inline-block";
      } else {
        resetCoverArtToDefault();
      }
    },
    onError: function(error) {
      console.warn("Could not read ID3 tags:", error.type, error.info);
      // Reset fields
      titleInput.value = "";
      artistInput.value = "";
      albumInput.value = "";
      yearInput.value = "";
      trackInput.value = "";
      genreInput.value = "";
      commentInput.value = "";
      resetCoverArtToDefault();
    }
  });
}

// Convert AudioBuffer to Waveform and load in WaveSurfer
function loadBufferIntoEditor(audioBuffer) {
  currentAudioBuffer = audioBuffer;
  
  // Set badge duration
  audioDurationBadge.textContent = formatTime(audioBuffer.duration);

  // Initialize WaveSurfer
  if (wavesurfer) {
    wavesurfer.destroy();
  }

  wsRegions = WaveSurfer.Regions.create();
  
  wavesurfer = WaveSurfer.create({
    container: '#waveform',
    waveColor: '#4b5563',
    progressColor: '#a855f7',
    cursorColor: '#ec4899',
    cursorWidth: 2,
    barWidth: 2,
    barGap: 1,
    barRadius: 2,
    height: 128,
    plugins: [wsRegions]
  });

  // Convert AudioBuffer to WAV Blob so WaveSurfer v7 can play it natively
  const wavBlob = audioBufferToWav(audioBuffer);
  const wavUrl = URL.createObjectURL(wavBlob);
  
  wavesurfer.load(wavUrl);

  wavesurfer.on('ready', () => {
    waveformLoader.style.display = "none";
    
    // Reset play controls
    playBtn.innerHTML = '<i class="fa-solid fa-play"></i>';
    wavesurfer.setVolume(volumeSlider.value / 100);
    wavesurfer.setPlaybackRate(parseFloat((speedSlider.value / 100).toFixed(2)));

    // Create selection region
    const duration = wavesurfer.getDuration();
    wsRegions.clearRegions();
    activeRegion = wsRegions.addRegion({
      start: duration * 0.15,
      end: duration * 0.85,
      color: 'rgba(168, 85, 247, 0.15)',
      drag: true,
      resize: true
    });

    updateSelectionDisplay(activeRegion);
  });

  wavesurfer.on('play', () => {
    playBtn.innerHTML = '<i class="fa-solid fa-pause"></i>';
  });

  wavesurfer.on('pause', () => {
    playBtn.innerHTML = '<i class="fa-solid fa-play"></i>';
  });

  wavesurfer.on('timeupdate', (time) => {
    timeCurrent.textContent = formatTime(time);
    
    // Region looping logic
    if (isLooping && activeRegion && wavesurfer.isPlaying()) {
      if (time >= activeRegion.end || time < activeRegion.start) {
        wavesurfer.setTime(activeRegion.start);
      }
    }
  });

  // Only allow one region
  wsRegions.on('region-created', (region) => {
    const all = wsRegions.getRegions();
    if (all.length > 1) {
      all[0].remove();
    }
    activeRegion = region;
    updateSelectionDisplay(region);
  });

  wsRegions.on('region-updated', (region) => {
    activeRegion = region;
    updateSelectionDisplay(region);
  });
}

function updateSelectionDisplay(region) {
  if (!region) return;
  timeStart.textContent = formatTime(region.start);
  timeEnd.textContent = formatTime(region.end);
  timeLength.textContent = formatTime(region.end - region.start);
}

// --- Audio Splicing & Editing Engine ---
async function applyAudioEdit(mode) {
  if (!currentAudioBuffer || !activeRegion) return;
  
  const start = activeRegion.start;
  const end = activeRegion.end;
  const duration = currentAudioBuffer.duration;
  const sampleRate = currentAudioBuffer.sampleRate;
  const channels = currentAudioBuffer.numberOfChannels;
  
  waveformLoader.style.display = "flex";
  
  if (wavesurfer) {
    wavesurfer.stop();
  }

  let offlineCtx;
  
  if (mode === "trim") {
    const trimDuration = end - start;
    offlineCtx = new OfflineAudioContext(channels, Math.round(trimDuration * sampleRate), sampleRate);
    
    const source = offlineCtx.createBufferSource();
    source.buffer = currentAudioBuffer;
    source.connect(offlineCtx.destination);
    source.start(0, start, trimDuration);
  } else if (mode === "cut") {
    const cutDuration = duration - (end - start);
    if (cutDuration <= 0.05) {
      waveformLoader.style.display = "none";
      return alert("The resulting audio file is too short to cut.");
    }
    
    offlineCtx = new OfflineAudioContext(channels, Math.round(cutDuration * sampleRate), sampleRate);
    
    // Part 1: before selection
    const source1 = offlineCtx.createBufferSource();
    source1.buffer = currentAudioBuffer;
    source1.connect(offlineCtx.destination);
    source1.start(0, 0, start);
    
    // Part 2: after selection
    const source2 = offlineCtx.createBufferSource();
    source2.buffer = currentAudioBuffer;
    source2.connect(offlineCtx.destination);
    // starts at `start` timeline, reading from `end` offset in buffer
    source2.start(start, end, duration - end);
  }
  
  try {
    const rendered = await offlineCtx.startRendering();
    loadBufferIntoEditor(rendered);
    
    // Show reset edits button since audio is modified
    resetEditsBtn.style.display = "inline-block";
  } catch (error) {
    console.error("Splicing rendering error:", error);
    alert("Failed to cut audio. Please try again.");
    waveformLoader.style.display = "none";
  }
}

// --- Cover Art Actions ---
function handleCoverImageFile(file) {
  if (!file.type.startsWith("image/")) {
    return alert("Please select a valid image file (JPEG or PNG).");
  }

  const reader = new FileReader();
  reader.onload = async function(e) {
    coverPreview.src = e.target.result;
    
    // Store image buffer for ID3 tagging
    coverArtBuffer = await file.arrayBuffer();
    coverArtType = file.type;
    removeCoverBtn.style.display = "inline-block";
  };
  reader.readAsDataURL(file);
}

function resetCoverArtToDefault() {
  coverPreview.src = defaultCoverArt;
  coverArtBuffer = null;
  coverArtType = "";
  removeCoverBtn.style.display = "none";
  coverInput.value = "";
}

// --- Metadata Tagger & Rendering (Save / Export) ---
tagForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  
  if (!currentAudioBuffer) {
    return alert("No audio loaded.");
  }

  // 1. Get Effects
  const volumeGain = parseFloat(volumeSlider.value) / 100;
  const speed = parseFloat((speedSlider.value / 100).toFixed(2));
  const bakeSpeed = bakeSpeedCheckbox.checked;
  
  let fadeIn = parseFloat(fadeInInput.value) || 0;
  let fadeOut = parseFloat(fadeOutInput.value) || 0;
  
  // 2. Prepare Offline Render (final volume/fades/speed)
  showProgressOverlay("Preparing Render", "Applying volume, fades, and effects...");
  
  const sampleRate = currentAudioBuffer.sampleRate;
  const channels = currentAudioBuffer.numberOfChannels;
  
  let finalDuration = currentAudioBuffer.duration;
  if (bakeSpeed) {
    finalDuration = currentAudioBuffer.duration / speed;
  }
  
  // Prevent overlaps
  if (fadeIn + fadeOut > finalDuration) {
    const sum = fadeIn + fadeOut;
    fadeIn = (fadeIn / sum) * finalDuration;
    fadeOut = (fadeOut / sum) * finalDuration;
  }
  
  const offlineCtx = new OfflineAudioContext(channels, Math.round(finalDuration * sampleRate), sampleRate);
  
  const source = offlineCtx.createBufferSource();
  source.buffer = currentAudioBuffer;
  
  if (bakeSpeed) {
    source.playbackRate.value = speed;
  }
  
  const gainNode = offlineCtx.createGain();
  source.connect(gainNode);
  gainNode.connect(offlineCtx.destination);
  
  // Set volume and fades in Offline Audio Context
  gainNode.gain.setValueAtTime(volumeGain, 0);
  
  if (fadeIn > 0) {
    gainNode.gain.setValueAtTime(0, 0);
    gainNode.gain.linearRampToValueAtTime(volumeGain, fadeIn);
  }
  
  if (fadeOut > 0) {
    gainNode.gain.setValueAtTime(volumeGain, finalDuration - fadeOut);
    gainNode.gain.linearRampToValueAtTime(0, finalDuration);
  }
  
  source.start(0);
  
  try {
    const finalBuffer = await offlineCtx.startRendering();
    
    // 3. Encode to MP3 in Web Worker
    encodeMP3(finalBuffer);
  } catch (err) {
    console.error("Rendering error:", err);
    alert("Export rendering failed: " + err.message);
    hideProgressOverlay();
  }
});

function encodeMP3(audioBuffer) {
  updateProgressOverlay("Encoding MP3", "Initializing encoder...", 0);
  
  const left = audioBuffer.getChannelData(0);
  const right = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : null;
  const sampleRate = audioBuffer.sampleRate;
  
  // Initialize worker
  currentWorker = new Worker(workerUrl);
  
  // Prepare transferable buffers
  const leftTransferable = left.slice(0); // clone to isolate transfer
  const rightTransferable = right ? right.slice(0) : null;
  
  const transferList = [leftTransferable.buffer];
  if (rightTransferable) {
    transferList.push(rightTransferable.buffer);
  }
  
  currentWorker.postMessage({
    type: 'start',
    left: leftTransferable,
    right: rightTransferable,
    sampleRate: sampleRate,
    kbps: 128
  }, transferList);
  
  // Setup Cancel Button
  progressCancelContainer.style.display = "block";
  cancelRenderBtn.onclick = () => {
    if (currentWorker) {
      currentWorker.terminate();
      currentWorker = null;
    }
    hideProgressOverlay();
  };

  currentWorker.onmessage = function(e) {
    if (e.data.type === 'progress') {
      updateProgressOverlay("Encoding MP3", `Processing audio samples...`, e.data.progress);
    } else if (e.data.type === 'done') {
      currentWorker = null;
      progressCancelContainer.style.display = "none";
      
      // 4. Write ID3 Tags & Download
      writeMetadataAndDownload(e.data.buffer);
    }
  };
}

function writeMetadataAndDownload(mp3ArrayBuffer) {
  updateProgressOverlay("Writing Metadata", "Writing ID3 tags and cover artwork...", 95);
  
  try {
    const writer = new ID3Writer(mp3ArrayBuffer);
    
    writer.setFrame("TIT2", titleInput.value)
          .setFrame("TPE1", [artistInput.value])
          .setFrame("TALB", albumInput.value)
          .setFrame("TCON", [genreInput.value]);
          
    const yearVal = parseInt(yearInput.value, 10);
    if (!isNaN(yearVal)) {
      writer.setFrame("TYER", yearVal);
    }
    
    if (trackInput.value) {
      writer.setFrame("TRCK", trackInput.value);
    }
    
    if (commentInput.value) {
      writer.setFrame("COMM", {
        description: 'Comment',
        text: commentInput.value,
        language: 'eng'
      });
    }
    
    if (coverArtBuffer) {
      writer.setFrame("APIC", {
        type: 3, // Cover (front)
        data: coverArtBuffer,
        description: 'Album Cover',
        useUnicodeEncoding: true
      });
    }
    
    writer.addTag();
    const finalBlob = writer.getBlob();
    
    updateProgressOverlay("Export Complete", "Starting download...", 100);
    
    // Determine download file name from Track Title
    const trackTitle = titleInput.value.trim();
    let downloadName = "";
    if (trackTitle) {
      downloadName = sanitizeFilename(trackTitle) + ".mp3";
    } else {
      downloadName = "edited_" + originalFileName;
    }
    
    setTimeout(() => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(finalBlob);
      link.download = downloadName;
      link.click();
      
      hideProgressOverlay();
    }, 500);
    
  } catch (err) {
    console.error("Error writing ID3 tags:", err);
    alert("Failed to write metadata tags to MP3. The audio was rendered but tags couldn't be saved: " + err.message);
    
    // Download untagged file as fallback
    const fallbackBlob = new Blob([mp3ArrayBuffer], { type: 'audio/mp3' });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(fallbackBlob);
    
    const trackTitle = titleInput.value.trim();
    let downloadName = "";
    if (trackTitle) {
      downloadName = sanitizeFilename(trackTitle) + ".mp3";
    } else {
      downloadName = "untagged_" + originalFileName;
    }
    
    link.download = downloadName;
    link.click();
    hideProgressOverlay();
  }
}

function sanitizeFilename(name) {
  return name.replace(/[\\/:*?"<>|]/g, "_").trim();
}

// --- Helper Functions ---

// AudioBuffer to WAV conversion helper
function audioBufferToWav(buffer) {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const format = 1; // Uncompressed LPCM
  const bitDepth = 16;

  // Interleave channels
  const result = new Float32Array(buffer.length * numChannels);
  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < buffer.length; i++) {
      result[i * numChannels + channel] = channelData[i];
    }
  }

  const bytes = new Uint8Array(44 + result.length * 2);
  const view = new DataView(bytes.buffer);

  // RIFF Header
  view.setUint32(0, 0x52494646, false); // "RIFF"
  view.setUint32(4, 36 + result.length * 2, true);
  view.setUint32(8, 0x57415645, false); // "WAVE"
  view.setUint32(12, 0x666d7420, false); // "fmt "
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, bitDepth, true);
  view.setUint32(36, 0x64617461, false); // "data"
  view.setUint32(40, result.length * 2, true);

  // Write PCM data
  for (let i = 0; i < result.length; i++) {
    let s = Math.max(-1, Math.min(1, result[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
  }

  return new Blob([view], { type: 'audio/wav' });
}

function formatTime(sec) {
  if (isNaN(sec) || sec === Infinity) return "0:00.00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 100);
  return `${m}:${s.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
}

// --- UI Progress Overlay Helpers ---
function showProgressOverlay(title, status) {
  progressOverlay.style.display = "flex";
  progressTitle.textContent = title;
  progressStatus.textContent = status;
  setProgressPercent(0);
}

function updateProgressOverlay(title, status, percent) {
  progressTitle.textContent = title;
  progressStatus.textContent = status;
  setProgressPercent(percent);
}

function setProgressPercent(percent) {
  progressPercent.textContent = `${percent}%`;
  
  // Progress Ring SVG animation
  const radius = 50;
  const circumference = 2 * Math.PI * radius; // 314.159
  const offset = circumference - (percent / 100) * circumference;
  progressRingBar.style.strokeDashoffset = offset;
}

function hideProgressOverlay() {
  progressOverlay.style.display = "none";
  progressCancelContainer.style.display = "none";
}