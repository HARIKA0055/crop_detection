// DOM Elements
const uploadTabBtn = document.querySelector('[data-tab="upload"]');
const cameraTabBtn = document.querySelector('[data-tab="camera"]');
const uploadArea = document.getElementById('upload-area');
const cameraArea = document.getElementById('camera-area');
const fileInput = document.getElementById('file-upload');
const dropZone = document.getElementById('drop-zone');
const videoFeed = document.getElementById('video-feed');
const captureBtn = document.getElementById('capture-btn');
const previewArea = document.getElementById('preview-area');
const imagePreview = document.getElementById('image-preview');
const resetBtn = document.getElementById('reset-btn');
const analyzeBtn = document.getElementById('analyze-btn');
const inputSection = document.getElementById('input-section');
const loadingSection = document.getElementById('loading-section');
const resultsSection = document.getElementById('results-section');
const newScanBtn = document.getElementById('new-scan-btn');
const errorModal = document.getElementById('error-modal');
const closeModalBtn = document.getElementById('close-modal');
const retryBtn = document.getElementById('retry-btn');
const invalidImageModal = document.getElementById('invalid-image-modal');
const closeInvalidModalBtn = document.getElementById('close-invalid-modal');
const retryInvalidBtn = document.getElementById('retry-invalid-btn');

let currentStream = null;

// Tab Switching
uploadTabBtn.addEventListener('click', () => {
    switchTab('upload');
    stopCamera();
});

cameraTabBtn.addEventListener('click', () => {
    switchTab('camera');
    startCamera();
});

function switchTab(tab) {
    if (tab === 'upload') {
        uploadTabBtn.classList.add('active');
        cameraTabBtn.classList.remove('active');
        uploadArea.style.display = 'block';
        cameraArea.style.display = 'none';
        previewArea.style.display = 'none';
    } else {
        cameraTabBtn.classList.add('active');
        uploadTabBtn.classList.remove('active');
        cameraArea.style.display = 'block';
        uploadArea.style.display = 'none';
        previewArea.style.display = 'none';
    }
}

// Camera Functions
async function startCamera() {
    try {
        currentStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }
        });
        videoFeed.srcObject = currentStream;
    } catch (err) {
        console.error("Camera error:", err);
        alert("Unable to access camera. Please allow camera permissions or use the upload option.");
        switchTab('upload');
    }
}

function stopCamera() {
    if (currentStream) {
        currentStream.getTracks().forEach(track => track.stop());
        currentStream = null;
    }
}

// Capture Photo
captureBtn.addEventListener('click', () => {
    const canvas = document.createElement('canvas');
    canvas.width = videoFeed.videoWidth;
    canvas.height = videoFeed.videoHeight;
    canvas.getContext('2d').drawImage(videoFeed, 0, 0);

    showPreview(canvas.toDataURL('image/jpeg'));
    stopCamera();
});

// File Upload Functions
fileInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
        handleFile(e.target.files[0]);
    }
});

dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('dragover');
});

dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('dragover');
});

dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleFile(e.dataTransfer.files[0]);
    }
});

function handleFile(file) {
    if (!file.type.startsWith('image/')) {
        alert("Please upload a valid image file.");
        return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
        showPreview(e.target.result);
    };
    reader.readAsDataURL(file);
}

function showPreview(src) {
    imagePreview.src = src;
    uploadArea.style.display = 'none';
    cameraArea.style.display = 'none';
    previewArea.style.display = 'block';
}

// Reset Image
resetBtn.addEventListener('click', () => {
    fileInput.value = '';
    imagePreview.src = '';
    if (uploadTabBtn.classList.contains('active')) {
        switchTab('upload');
    } else {
        switchTab('camera');
        startCamera();
    }
});

// Analysis logic
analyzeBtn.addEventListener('click', async () => {
    // 1. Get the image
    let imageBlob = null;

    if (uploadTabBtn.classList.contains('active')) {
        // From File Upload
        const file = fileInput.files[0];
        if (!file) {
            alert("Please select an image first.");
            return;
        }
        imageBlob = file;
    } else {
        // From Camera preview
        const dataUrl = imagePreview.src;
        if (!dataUrl || !dataUrl.startsWith('data:image/')) {
            alert("Please capture an image first.");
            return;
        }
        // Convert base64 to Blob
        const fetchRes = await fetch(dataUrl);
        imageBlob = await fetchRes.blob();
    }

    inputSection.style.display = 'none';
    loadingSection.style.display = 'flex';

    // First, text changes to validation
    const messages = [
        "Sending image to AI brain...",
        "Validating image content...",
        "Checking for crop/leaf structures...",
        "Scanning leaf texture and color...",
        "Identifying crop variation...",
        "Analyzing stress markers...",
        "Generating actionable recommendations..."
    ];

    let msgIndex = 0;
    const loadingText = document.getElementById('loading-text');

    const interval = setInterval(() => {
        msgIndex++;
        if (msgIndex < messages.length) {
            loadingText.textContent = messages[msgIndex];
        }
    }, 1500);

    try {
        const formData = new FormData();
        formData.append("file", imageBlob, "leaf_image.jpg");

        // Send to our local FastAPI server
        const apiUrl = window.location.origin.startsWith('http') ? `${window.location.origin}/api/analyze` : "http://localhost:8000/api/analyze";
        const response = await fetch(apiUrl, {
            method: "POST",
            body: formData
        });

        clearInterval(interval);
        loadingSection.style.display = 'none';

        if (!response.ok) {
            throw new Error(`Server returned ${response.status}`);
        }

        const data = await response.json();

        if (data.isValid === false) {
            showInvalidImageModal();
        } else if (data.isUnclear === true) {
            showErrorModal();
        } else {
            generateDynamicReport(data);
            resultsSection.style.display = 'block';
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }

    } catch (err) {
        clearInterval(interval);
        loadingSection.style.display = 'none';
        console.error("Analysis Failed:", err);
        alert("Failed to connect to the backend server. Please ensure app.py is running on port 8000.");
        resetBtn.click();
    }
});

// New Scan
newScanBtn.addEventListener('click', () => {
    resultsSection.style.display = 'none';
    resetBtn.click();
    inputSection.style.display = 'block';
    window.scrollTo({ top: 0, behavior: 'smooth' });
});

// Error Modal
function showErrorModal() {
    errorModal.classList.add('active');
    inputSection.style.display = 'block';
}

closeModalBtn.addEventListener('click', () => {
    errorModal.classList.remove('active');
});

retryBtn.addEventListener('click', () => {
    errorModal.classList.remove('active');
    resetBtn.click();
    window.scrollTo({ top: 0, behavior: 'smooth' });
});

// Invalid Image Modal
function showInvalidImageModal() {
    invalidImageModal.classList.add('active');
    inputSection.style.display = 'block';
}

closeInvalidModalBtn.addEventListener('click', () => {
    invalidImageModal.classList.remove('active');
});

retryInvalidBtn.addEventListener('click', () => {
    invalidImageModal.classList.remove('active');
    resetBtn.click();
    window.scrollTo({ top: 0, behavior: 'smooth' });
});

function generateDynamicReport(data) {
    document.getElementById('res-crop-name').textContent = data.crop || "Unknown Crop";
    document.getElementById('res-growth-stage').textContent = data.stage || "Unknown Stage";

    document.getElementById('res-primary-issue').textContent = data.issue || "Healthy";

    const indContainer = document.getElementById('res-indicators');
    indContainer.innerHTML = '';
    if (data.indicators) {
        data.indicators.forEach(ind => {
            const li = document.createElement('li');
            li.textContent = ind;
            indContainer.appendChild(li);
        });
    }

    document.getElementById('res-confidence').textContent = data.confidence || "N/A";
    document.getElementById('res-conf-reason').textContent = data.confReason || "";

    const badge = document.getElementById('res-severity-badge');
    badge.textContent = data.severity || "Low";
    badge.className = `data-badge ${data.sevClass || 'low'}`;
    document.getElementById('res-severity-reason').textContent = data.sevReason || "";

    document.getElementById('res-time-impact').textContent = data.timeImpact || "N/A";
    document.getElementById('res-collapse-time').textContent = data.timeCollapse || "N/A";
    document.getElementById('res-yield-treated').textContent = data.yieldSaved || "N/A";
    document.getElementById('res-yield-ignored').textContent = data.yieldLost || "N/A";

    const solContainer = document.getElementById('res-solutions');
    solContainer.innerHTML = '';
    if (data.solutions) {
        data.solutions.forEach(sol => {
            const li = document.createElement('li');
            li.innerHTML = sol;
            solContainer.appendChild(li);
        });
    }

    const rlContainer = document.getElementById('res-real-life');
    rlContainer.innerHTML = '';
    if (data.realLife) {
        data.realLife.forEach(rl => {
            const li = document.createElement('li');
            li.innerHTML = rl;
            rlContainer.appendChild(li);
        });
    }

    lucide.createIcons();
}
