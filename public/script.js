import { db } from "./firebase.js";
import { collection, addDoc, getDocs } from "https://www.gstatic.com/firebasejs/9.22.1/firebase-firestore.js";

/* TUNABLE: how many fish to add/remove for visibility */
const ADD_PER_RIGHT = 3;         // fish added per RIGHT swipe
const REMOVE_PER_TWO_LEFT = 2;   // fish removed per TWO LEFT swipes

let currentStatement = "";
let nextStatement = "";

/* Read all feedback docs and compute net fish count.
   Positive = rightCount * ADD_PER_RIGHT
   Negative = floor(leftCount/2) * REMOVE_PER_TWO_LEFT
   Always return at least 1. */
async function getNetFishCount() {
  const snapshot = await getDocs(collection(db, "feedbackClicks"));
  let rightCount = 0;
  let leftCount = 0;
  snapshot.forEach(doc => {
    const dir = doc.data().direction;
    if (dir === "right") rightCount++;
    if (dir === "left") leftCount++;
  });
  const positiveFish = rightCount * ADD_PER_RIGHT;
  const negativeFish = Math.floor(leftCount / 2) * REMOVE_PER_TWO_LEFT;
  const net = positiveFish - negativeFish;
  return Math.max(1, Math.floor(net));
}

/* Fetch a short statement from backend API; fallback string on error */
async function fetchStatement() {
  try {
    const res = await fetch("/api/statement");
    const data = await res.json();
    if (data.statement) return data.statement;
  } catch {}
  return "Team members feel that collaboration in the workplace could be improved.";
}

/* Update iframe visual filter and post mood (positive/negative) */
async function applyAquariumFilter() {
  const snapshot = await getDocs(collection(db, "feedbackClicks"));
  let rightCount = 0;
  let leftCount = 0;
  snapshot.forEach(doc => {
    const dir = doc.data().direction;
    if (dir === "right") rightCount++;
    if (dir === "left") leftCount++;
  });

  const aquariumIframe = document.getElementById("aquarium-webgl");
  if (!aquariumIframe) return;

  aquariumIframe.style.transition = "filter 1.8s ease";

  const total = rightCount + leftCount;
  const balance = total > 0 ? (rightCount - leftCount) / total : 0; // -1..+1
  let mood = "positive";

  if (balance > 0.25) {
    aquariumIframe.style.filter = `
      brightness(1.25)
      saturate(1.35)
      hue-rotate(10deg)
      contrast(1.05)
    `;
    mood = "positive";
  } else if (balance < -0.25) {
    aquariumIframe.style.filter = `
      brightness(0.75)
      saturate(0.7)
      hue-rotate(220deg)
      contrast(0.95)
    `;
    mood = "negative";
  } else {
    aquariumIframe.style.filter = `
      brightness(1)
      saturate(1)
      hue-rotate(0deg)
      contrast(1)
    `;
    mood = "positive";
  }

  if (aquariumIframe && aquariumIframe.contentWindow) {
    aquariumIframe.contentWindow.postMessage({ type: "setMood", mood }, "*");
  }
}

/* Update bubble text and prefetch next statement */
async function updateMoodBubble() {
  const moodBubble = document.getElementById("mood-bubble");
  let statement = "Loading workplace statement...";
  try {
    statement = await fetchStatement();
  } catch {
    statement = "Team members feel that collaboration in the workplace could be improved.";
  }
  currentStatement = statement;
  moodBubble.innerHTML = `<span>${statement}</span>`;
  setupMoodBubbleSwipe();
  nextStatement = await fetchStatement();
}
window.updateMoodBubble = updateMoodBubble;

/* Persist a swipe to Firestore */
export async function saveSwipe(statement, direction) {
  await addDoc(collection(db, "feedbackClicks"), {
    statement: statement,
    direction: direction,
    timestamp: new Date()
  });
}

/* Initialize on load: set bubble and tell iframe initial fish count & mood */
window.onload = async () => {
  setTimeout(updateMoodBubble, 200);

  const aquariumIframe = document.getElementById("aquarium-webgl");
  const netFishCount = await getNetFishCount();
  if (aquariumIframe && aquariumIframe.contentWindow) {
    aquariumIframe.contentWindow.postMessage({ type: "setFishCount", count: netFishCount }, "*");
  }

  try {
    const snapshot2 = await getDocs(collection(db, "feedbackClicks"));
    let rc = 0, lc = 0;
    snapshot2.forEach(doc => {
      const dir = doc.data().direction;
      if (dir === "right") rc++;
      if (dir === "left") lc++;
    });
    const initialMood = lc > rc ? "negative" : "positive";
    if (aquariumIframe && aquariumIframe.contentWindow) {
      aquariumIframe.contentWindow.postMessage({ type: "setMood", mood: initialMood }, "*");
    }
  } catch {}

  await applyAquariumFilter();
};

window.addEventListener("resize", () => {
  setTimeout(updateMoodBubble, 220);
});

/* Tinder-style swipe handling for the mood bubble */
function setupMoodBubbleSwipe() {
  const bubble = document.getElementById("mood-bubble");
  bubble.onpointerdown = null;
  bubble.onpointermove = null;
  bubble.onpointerup = null;

  let dragging = false;
  let startX = 0;
  let currentX = 0;
  let swipeHandled = false;

  bubble.style.transform = "translate(-50%, -50%) scale(1.12) rotate(0deg)";
  bubble.style.transition = "transform 0.55s cubic-bezier(.25,1,.5,1), opacity 0.55s";

  bubble.onpointerdown = function(e) {
    dragging = true;
    startX = e.clientX;
    currentX = 0;
    swipeHandled = false;
    bubble.setPointerCapture(e.pointerId);
    bubble.style.transition = "none";
    bubble.style.cursor = "grabbing";
  };

  bubble.onpointermove = function(e) {
    if (!dragging) return;
    currentX = e.clientX - startX;
    let rotate = currentX / 12;
    bubble.style.transform = `translate(calc(-50% + ${currentX}px), -50%) scale(1.08) rotate(${rotate}deg)`;
    if (currentX > 0) {
      bubble.classList.add("positive-shadow");
      bubble.classList.remove("negative-shadow");
    } else if (currentX < 0) {
      bubble.classList.add("negative-shadow");
      bubble.classList.remove("positive-shadow");
    } else {
      bubble.classList.remove("positive-shadow", "negative-shadow");
    }
  };

  bubble.onpointerup = function(e) {
    if (!dragging || swipeHandled) return;
    dragging = false;
    bubble.releasePointerCapture(e.pointerId);
    bubble.style.cursor = "grab";
    swipeHandled = true;
    bubble.classList.remove("positive-shadow", "negative-shadow");

    async function handleSwipe(direction) {
      bubble.style.opacity = "0";
      setTimeout(async () => {
        currentStatement = nextStatement;
        bubble.innerHTML = `<span>${currentStatement}</span>`;
        bubble.style.opacity = "1";
        bubble.style.transition = "transform 0.55s cubic-bezier(.25,1,.5,1), opacity 0.55s";
        bubble.style.transform = "translate(-50%, -50%) scale(1.12) rotate(0deg)";

        await saveSwipe(currentStatement, direction);
        nextStatement = await fetchStatement();

        const aquariumIframe = document.getElementById("aquarium-webgl");
        const netFishCount = await getNetFishCount();
        if (aquariumIframe && aquariumIframe.contentWindow) {
          aquariumIframe.contentWindow.postMessage({ type: "setFishCount", count: netFishCount }, "*");
        }

        await applyAquariumFilter();

        if (direction === "right") {
          console.log("Swiped right");
          showToast("One positive feedback recorded");
        } else {
          console.log("Swiped left");
          showToast("One negative feedback recorded");
        }
      }, 250);
    }

    if (currentX > window.innerWidth / 4) {
      showToast("One positive feedback recorded");
      bubble.style.transition = "transform 0.55s cubic-bezier(.25,1,.5,1), opacity 0.55s";
      bubble.style.transform = `translate(200vw, -50%) scale(1.06) rotate(18deg)`;
      setTimeout(() => handleSwipe("right"), 550);
    } else if (currentX < -window.innerWidth / 4) {
      showToast("One negative feedback recorded");
      bubble.style.transition = "transform 0.55s cubic-bezier(.25,1,.5,1), opacity 0.55s";
      bubble.style.transform = `translate(-200vw, -50%) scale(1.06) rotate(-18deg)`;
      setTimeout(() => handleSwipe("left"), 550);
    } else {
      bubble.style.transition = "transform 0.55s cubic-bezier(.25,1,.5,1), opacity 0.55s";
      bubble.style.transform = "translate(-50%, -50%) scale(1.12) rotate(0deg)";
    }
  };
}

/* Toast */
function showToast(message) {
  let toastText = document.getElementById("toast-notif");
  if (!toastText) {
    toastText = document.createElement("div");
    toastText.id = "toast-notif";
    document.body.appendChild(toastText);
  }
  toastText.textContent = message;
  toastText.classList.add("show");
  setTimeout(() => {
    toastText.classList.remove("show");
  }, 3000);
}