import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

// Card data for the StackedCards glass component
export const cardData = [
    {
        id: 1,
        title: "Real-time Detection",
        description: "Instant hand gesture recognition powered by MediaPipe AI with 21-landmark hand tracking at 30fps.",
        color: "rgba(0, 212, 170, 0.8)",
    },
    {
        id: 2,
        title: "Custom Gestures",
        description: "Define and train your own unique hand gestures. Record samples, train the KNN model, and start controlling.",
        color: "rgba(79, 140, 255, 0.8)",
    },
    {
        id: 3,
        title: "Desktop Actions",
        description: "Map gestures to 27+ keyboard shortcuts — media controls, navigation, system commands, and more.",
        color: "rgba(139, 92, 246, 0.8)",
    },
    {
        id: 4,
        title: "ML-Powered Pipeline",
        description: "3-service microservice architecture: Python ML, Node.js API, and React Dashboard connected via WebSockets.",
        color: "rgba(236, 72, 153, 0.8)",
    },
    {
        id: 5,
        title: "Adaptive Precision",
        description: "Fine-tune confidence thresholds, cooldowns, and debounce buffers for precise gesture control.",
        color: "rgba(245, 158, 11, 0.8)",
    },
];
