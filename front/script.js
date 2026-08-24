window.addEventListener("DOMContentLoaded", () => {
    // 화면 상태
    let trips = [];
    let selectedTripId = null;
    let editingRecordId = null;

    // DOM 요소 찾기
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

    const imagePreviewContainer =
    document.querySelector("#imagePreviewContainer");

    const imagePreview =
    document.querySelector("#imagePreview");

    
    const recordSubmitButton = document.querySelector("#recordSubmitButton");
    const cancelEditButton = document.querySelector("#cancelEditButton");
    const recordList = document.querySelector("#recordList");

    const authSection = document.getElementById("authSection");
    const appSection = document.getElementById("appSection");

    const signupForm = document.getElementById("signupForm");
    const loginForm = document.getElementById("loginForm");
    

    // 필요한 HTML 요소가 없으면 실행을 중단해서 원인을 바로 확인할 수 있게 한다.
    const requiredElements = {
        tripForm,
        tripList,
        message,
        refreshTripButton,
        emptyRecordPanel,
        recordPanel,
        selectedTripTitle,
        selectedTripInfo,
        deleteTripButton,
        recordForm,
        recordFormTitle,
        recordComment,
        recordImage,
        recordSubmitButton,
        cancelEditButton,
        recordList
    };

    for (const [name, element] of Object.entries(requiredElements)) {
        if (!element) {
            console.error(`HTML에서 #${name} 요소를 찾을 수 없습니다.`);
            return;
        }
    }

    // 이벤트 등록
    refreshTripButton.addEventListener("click", loadTrips);
    tripForm.addEventListener("submit", handleTripSubmit);
    deleteTripButton.addEventListener("click", handleDeleteTrip);
    recordForm.addEventListener("submit", handleRecordSubmit);
    cancelEditButton.addEventListener("click", resetRecordForm);
    recordImage.addEventListener("change", showImagePreview);

    // 모든 DOM 요소와 이벤트 등록이 끝난 뒤 최초 데이터를 불러온다.
    loadTrips();

    async function loadTrips() {
        try {
            const response = await fetch("/api/trips");
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "여행 목록 요청에 실패했습니다.");
            }

            // 서버 응답은 { trips: [...] } 형태이므로 data.trips를 사용해야 한다.
            trips = data.trips || [];
            console.log(trips.length)

            renderTrips();

            if (selectedTripId !== null) {
                const selectedTripStillExists = trips.some(
                    (trip) => trip.id === selectedTripId
                    );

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
            tripList.innerHTML =
        `<p class="empty-message">여행 목록을 불러오지 못했습니다.</p>`;
    }
}

function renderTrips() {
    tripList.innerHTML = "";

    if (trips.length === 0) {
        tripList.innerHTML =
    `<p class="empty-message">아직 저장된 여행이 없습니다.</p>`;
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

async function handleTripSubmit(event) {
    event.preventDefault();

    const title = document.querySelector("#tripTitle").value;
    const location = document.querySelector("#tripLocation").value;
    const startDate = document.querySelector("#tripStartDate").value;
    const endDate = document.querySelector("#tripEndDate").value;

    const newTrip = {
        title,
        location,
        startDate,
        endDate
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
            message.textContent =
            data.message || "여행 저장에 실패했습니다.";
            return;
        }

        message.textContent =
        data.message || "여행이 저장되었습니다.";

        tripForm.reset();
        await loadTrips();
    } catch (error) {
        console.error(error);
        message.textContent = "서버와 연결할 수 없습니다.";
    }
}

async function handleDeleteTrip() {
        // id가 0일 수도 있으므로 !selectedTripId로 검사하면 안 된다.
    if (selectedTripId === null) {
        message.textContent = "먼저 여행을 선택해주세요.";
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
            message.textContent =
            data.message || "여행 삭제에 실패했습니다.";
            return;
        }

        message.textContent =
        data.message || "여행이 삭제되었습니다.";

        selectedTripId = null;
        editingRecordId = null;

        hideRecordPanel();
        await loadTrips();
    } catch (error) {
        console.error(error);
        message.textContent = "서버와 연결할 수 없습니다.";
    }
}

async function handleRecordSubmit(event) {
    event.preventDefault();

    if (selectedTripId === null) {
        message.textContent = "먼저 여행을 선택해주세요.";
        return;
    }

        // record id 역시 0일 수 있으므로 null로 비교해야 한다.
    if (editingRecordId !== null) {
        await updateRecord();
    } else {
        await createRecord();
    }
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
    const selectedTrip = trips.find(
        (trip) => trip.id === selectedTripId
        );

    if (!selectedTrip) {
        return;
    }

    selectedTripTitle.textContent = selectedTrip.title;
    selectedTripInfo.textContent =
`${selectedTrip.location} · ${selectedTrip.startDate} ~ ${selectedTrip.endDate}`;
}

async function loadRecords(tripId) {
    try {
        const response = await fetch(`/api/trips/${tripId}/records`);
        const data = await response.json();

        if (!response.ok) {
            recordList.innerHTML =
            `<p class="empty-message">${escapeHTML(
                data.message || "기록을 불러오지 못했습니다."
                )}</p>`;
            return;
        }

        renderRecords(data.records || []);
    } catch (error) {
        console.error(error);
        recordList.innerHTML =
    `<p class="empty-message">기록 목록을 불러오지 못했습니다.</p>`;
}
}

function renderRecords(records) {
    recordList.innerHTML = "";

    if (records.length === 0) {
        recordList.innerHTML =
    `<p class="empty-message">아직 기록이 없습니다. 사진과 한줄 코멘트를 남겨보세요.</p>`;
    return;
}

records.forEach((record) => {
    const recordCard = document.createElement("article");
    recordCard.className = "record-card";

    const imageHTML = record.imagePath
    ? `<img src="${escapeHTML(record.imagePath)}"
                        alt="여행 기록 사진"
    class="record-image" />`
    : "";

    recordCard.innerHTML = `
                ${imageHTML}

                <div class="record-body">
                    <p>${escapeHTML(record.comment)}</p>
                    <span class="record-meta">
                        id: ${record.id}
                        ${record.createdAt
                            ? ` · ${formatDate(record.createdAt)}`
                            : ""}
                    </span>

                    <div class="record-buttons">
                        <button
                            type="button"
                            class="edit-record-button"
                            data-id="${record.id}">
                            편집
                        </button>

                        <button
                            type="button"
                            class="delete-record-button"
                            data-id="${record.id}">
                            삭제
                        </button>
                    </div>
                </div>
                        `;

                        const editButton =
                        recordCard.querySelector(".edit-record-button");
                        const deleteButton =
                        recordCard.querySelector(".delete-record-button");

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
        const response = await fetch(
    `/api/trips/${selectedTripId}/records`,
    {
        method: "POST",
        body: formData
    }
    );

        const data = await response.json();

        if (!response.ok) {
            message.textContent =
            data.message || "기록 저장에 실패했습니다.";
            return;
        }

        message.textContent =
        data.message || "기록이 저장되었습니다.";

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

    recordComment.value = record.comment || "";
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
        const response = await fetch(
    `/api/trips/${selectedTripId}/records/${editingRecordId}`,
    {
        method: "PUT",
        body: formData
    }
    );

        const data = await response.json();

        if (!response.ok) {
            message.textContent =
            data.message || "기록 수정에 실패했습니다.";
            return;
        }

        message.textContent =
        data.message || "기록이 수정되었습니다.";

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
        const response = await fetch(
    `/api/trips/${selectedTripId}/records/${recordId}`,
    {
        method: "DELETE"
    }
    );

        const data = await response.json();

        if (!response.ok) {
            message.textContent =
            data.message || "기록 삭제에 실패했습니다.";
            return;
        }

        message.textContent =
        data.message || "기록이 삭제되었습니다.";

        if (editingRecordId === recordId) {
            resetRecordForm();
        }

        await loadRecords(selectedTripId);
    } catch (error) {
        console.error(error);
        message.textContent = "서버와 연결할 수 없습니다.";
    }

    
}

function showImagePreview() {
    const imageFile = recordImage.files[0];

    if (!imageFile) {
        imagePreview.src = "";
        imagePreviewContainer.classList.add("hidden");
        return;
    }

    const imageURL = URL.createObjectURL(imageFile);

    imagePreview.src = imageURL;
    imagePreviewContainer.classList.remove("hidden");
}

function resetRecordForm() {
    editingRecordId = null;

    recordForm.reset();

    recordFormTitle.textContent = "기록 추가";
    recordSubmitButton.textContent = "기록 저장";
    cancelEditButton.classList.add("hidden");

    imagePreview.src = "";
    imagePreviewContainer.classList.add("hidden");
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

signupForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const username = document.getElementById("signupUsername").value;
    const password = document.getElementById("signupPassword").value;

    try {
        const response = await fetch("/api/auth/signup", {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                username: username,
                password: password
            })
        });

        const data = await response.json();

        if (response.ok) {
            alert(data.message);
        } else {
            alert(data.message);
        }
    } catch (error) {
        console.error("회원가입 요청 실패:", error);
        alert("서버와 통신하는 중 오류가 발생했습니다.");
    }
});



loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const username = document.getElementById("loginUsername").value;
    const password = document.getElementById("loginPassword").value;

    try {
        const response = await fetch("/api/auth/login", {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                username: username,
                password: password
            })
        });

        const data = await response.json();

        if (response.ok) {
            alert(data.message);
            authSection.style.display = "none";
            appSection.style.display = "block";
        } else {
            alert(data.message);
            
        }
    } catch (error) {
        console.error("로그인 요청 실패:", error);
        alert("서버와 통신하는 중 오류가 발생했습니다.");
    }
});


});

