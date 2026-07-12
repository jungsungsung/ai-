const tripForm = document.querySelector("#tripForm");
const tripList = document.querySelector("#tripList");
const message = document.querySelector("#message");
const refreshTripButton = document.querySelector("#refreshTripButton");

const emptyRecordPanel = document.querySelector("#emptyRecordPanel");
const recordPanel = document.querySelector("#recordPanel");

const selectedTripTitle = document.querySelector("#selectedTripTitle");
const selectedTripInfo = document.querySelector("#selectedTripInfo");
const deleteTripButton = document.querySelector("#deleteTripButton");

const recordForm = document.querySelector("#recordForm");
const recordFormTitle = document.querySelector("#recordFormTitle");
const recordComment = document.querySelector("#recordComment");
const recordImage = document.querySelector("#recordImage");
const recordSubmitButton = document.querySelector("#recordSubmitButton");
const cancelEditButton = document.querySelector("#cancelEditButton");
const recordList = document.querySelector("#recordList");

let trips = [];
let selectedTripId = null;
let editingRecordId = null;

window.addEventListener("DOMContentLoaded", () => {
    loadTrips();
});

refreshTripButton.addEventListener("click", () => {
    loadTrips();
});

tripForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const title = document.querySelector("#tripTitle").value;
    const location = document.querySelector("#tripLocation").value;
    const startDate = document.querySelector("#tripStartDate").value;
    const endDate = document.querySelector("#tripEndDate").value;

    const newTrip = {
        title: title,
        location: location,
        startDate: startDate,
        endDate: endDate
    };

    try {
        const response = await fetch("/api/trips", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(newTrip)
        });

        const data = await response.json();

        if (!response.ok) {
            message.textContent = data.message || "여행 저장에 실패했습니다.";
            return;
        }

        message.textContent = data.message || "여행이 저장되었습니다.";
        tripForm.reset();

        await loadTrips();
    } catch (error) {
        console.error(error);
        message.textContent = "서버와 연결할 수 없습니다.";
    }
});

deleteTripButton.addEventListener("click", async () => {
    if (!selectedTripId) {
        return;
    }

    const isConfirmed = confirm("이 여행과 기록을 삭제할까요?");

    if (!isConfirmed) {
        return;
    }

    try {
        const response = await fetch(`/api/trips/${selectedTripId}`, {
            method: "DELETE"
        });

        const data = await response.json();

        if (!response.ok) {
            message.textContent = data.message || "여행 삭제에 실패했습니다.";
            return;
        }

        message.textContent = data.message || "여행이 삭제되었습니다.";

        selectedTripId = null;
        editingRecordId = null;
        hideRecordPanel();

        await loadTrips();
    } catch (error) {
        console.error(error);
        message.textContent = "서버와 연결할 수 없습니다.";
    }
});

recordForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!selectedTripId) {
        message.textContent = "먼저 여행을 선택해주세요.";
        return;
    }

    if (editingRecordId) {
        await updateRecord();
    } else {
        await createRecord();
    }
});

cancelEditButton.addEventListener("click", () => {
    resetRecordForm();
});

const loadTrips = async() => {
    try {
        const response = await fetch("/api/trips");
        const data = await response.json();

        trips = data.records || [];

        renderTrips();

        if (selectedTripId) {
            const selectedTripStillExists = trips.some((trip) => trip.id === selectedTripId);
            if (selectedTripStillExists) {
                renderSelectedTripInfo();
                await loadRecords(selectedTripId);
            } else {
                selectedTripId = null;
                hideRecordPanel();
            }
        }
    } catch (error) {
        console.error(error);
        tripList.innerHTML = `<p class="empty-message">여행 목록을 불러오지 못했습니다.</p>`;
    }
}

const renderTrips = () => {
    tripList.innerHTML = "";

    if (trips.length === 0) {
        tripList.innerHTML = `<p class="empty-message">아직 저장된 여행이 없습니다.</p>`;
        return;
    }

    trips.forEach((trip) => {
        const tripCard = document.createElement("article");
        tripCard.className = "trip-card";

        if (trip.id === selectedTripId) {
            tripCard.classList.add("active");
        }

        tripCard.innerHTML = `
            <h3>${escapeHTML(trip.title)}</h3>
            <p>장소: ${escapeHTML(trip.location)}</p>
            <p>기간: ${escapeHTML(trip.startDate)} ~ ${escapeHTML(trip.endDate)}</p>
            <p>id: ${trip.id}</p>
        `;

        tripCard.addEventListener("click", async () => {
            selectedTripId = trip.id;
            editingRecordId = null;

            renderTrips();
            showRecordPanel();
            renderSelectedTripInfo();
            resetRecordForm();

            await loadRecords(trip.id);
        });

        tripList.appendChild(tripCard);
    });
}

function showRecordPanel() {
    emptyRecordPanel.classList.add("hidden");
    recordPanel.classList.remove("hidden");
}

function hideRecordPanel() {
    emptyRecordPanel.classList.remove("hidden");
    recordPanel.classList.add("hidden");
    recordList.innerHTML = "";
    resetRecordForm();
}

function renderSelectedTripInfo() {
    const selectedTrip = trips.find((trip) => trip.id === selectedTripId);

    if (!selectedTrip) {
        return;
    }

    selectedTripTitle.textContent = selectedTrip.title;
    selectedTripInfo.textContent = `${selectedTrip.location} · ${selectedTrip.startDate} ~ ${selectedTrip.endDate}`;
}

async function loadRecords(tripId) {
    try {
        const response = await fetch(`/api/trips/${tripId}/records`);
        const data = await response.json();

        if (!response.ok) {
            recordList.innerHTML = `<p class="empty-message">${data.message || "기록을 불러오지 못했습니다."}</p>`;
            return;
        }

        const records = data.records || [];
        renderRecords(records);
    } catch (error) {
        console.error(error);
        recordList.innerHTML = `<p class="empty-message">기록 목록을 불러오지 못했습니다.</p>`;
    }
}

function renderRecords(records) {
    recordList.innerHTML = "";

    if (records.length === 0) {
        recordList.innerHTML = `<p class="empty-message">아직 기록이 없습니다. 사진과 한줄 코멘트를 남겨보세요.</p>`;
        return;
    }

    records.forEach((record) => {
        const recordCard = document.createElement("article");
        recordCard.className = "record-card";

        const imageHTML = record.imagePath
            ? `<img src="${record.imagePath}" alt="여행 기록 사진" class="record-image" />`
            : "";

        recordCard.innerHTML = `
            ${imageHTML}

            <div class="record-body">
                <p>${escapeHTML(record.comment)}</p>
                <span class="record-meta">
                    id: ${record.id}
                    ${record.createdAt ? ` · ${formatDate(record.createdAt)}` : ""}
                </span>

                <div class="record-buttons">
                    <button class="edit-record-button" data-id="${record.id}">
                        편집
                    </button>

                    <button class="delete-record-button" data-id="${record.id}">
                        삭제
                    </button>
                </div>
            </div>
        `;

        const editButton = recordCard.querySelector(".edit-record-button");
        const deleteButton = recordCard.querySelector(".delete-record-button");

        editButton.addEventListener("click", () => {
            startEditRecord(record);
        });

        deleteButton.addEventListener("click", async () => {
            await deleteRecord(record.id);
        });

        recordList.appendChild(recordCard);
    });
}

async function createRecord() {
    const comment = recordComment.value;
    const imageFile = recordImage.files[0];

    const formData = new FormData();
    formData.append("comment", comment);

    if (imageFile) {
        formData.append("image", imageFile);
    }

    try {
        const response = await fetch(`/api/trips/${selectedTripId}/records`, {
            method: "POST",
            body: formData
        });

        const data = await response.json();

        if (!response.ok) {
            message.textContent = data.message || "기록 저장에 실패했습니다.";
            return;
        }

        message.textContent = data.message || "기록이 저장되었습니다.";
        resetRecordForm();

        await loadRecords(selectedTripId);
    } catch (error) {
        console.error(error);
        message.textContent = "서버와 연결할 수 없습니다.";
    }
}

function startEditRecord(record) {
    editingRecordId = record.id;

    recordFormTitle.textContent = "기록 편집";
    recordSubmitButton.textContent = "기록 수정 완료";
    cancelEditButton.classList.remove("hidden");

    recordComment.value = record.comment;
    recordImage.value = "";
}

async function updateRecord() {
    const comment = recordComment.value;
    const imageFile = recordImage.files[0];

    const formData = new FormData();
    formData.append("comment", comment);

    if (imageFile) {
        formData.append("image", imageFile);
    }

    try {
        const response = await fetch(`/api/trips/${selectedTripId}/records/${editingRecordId}`, {
            method: "PATCH",
            body: formData
        });

        const data = await response.json();

        if (!response.ok) {
            message.textContent = data.message || "기록 수정에 실패했습니다.";
            return;
        }

        message.textContent = data.message || "기록이 수정되었습니다.";
        resetRecordForm();

        await loadRecords(selectedTripId);
    } catch (error) {
        console.error(error);
        message.textContent = "서버와 연결할 수 없습니다.";
    }
}

async function deleteRecord(recordId) {
    const isConfirmed = confirm("이 기록을 삭제할까요?");

    if (!isConfirmed) {
        return;
    }

    try {
        const response = await fetch(`/api/trips/${selectedTripId}/records/${recordId}`, {
            method: "DELETE"
        });

        const data = await response.json();

        if (!response.ok) {
            message.textContent = data.message || "기록 삭제에 실패했습니다.";
            return;
        }

        message.textContent = data.message || "기록이 삭제되었습니다.";

        if (editingRecordId === recordId) {
            resetRecordForm();
        }

        await loadRecords(selectedTripId);
    } catch (error) {
        console.error(error);
        message.textContent = "서버와 연결할 수 없습니다.";
    }
}

function resetRecordForm() {
    editingRecordId = null;

    recordForm.reset();
    recordFormTitle.textContent = "기록 추가";
    recordSubmitButton.textContent = "기록 저장";
    cancelEditButton.classList.add("hidden");
}

function escapeHTML(value) {
    if (value === undefined || value === null) {
        return "";
    }

    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function formatDate(dateString) {
    const date = new Date(dateString);

    if (Number.isNaN(date.getTime())) {
        return "";
    }

    return date.toLocaleString("ko-KR");
}