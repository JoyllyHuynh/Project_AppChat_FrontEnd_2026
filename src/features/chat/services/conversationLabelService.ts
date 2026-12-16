const getStorageKey = (username) => {
    const account = String(username || "guest")
        .trim()
        .toLowerCase();

    return `webchat_user_preferences:${account}`;
};

const LEGACY_DEFAULT_LABEL_IDS = new Set([
    "label-work",
    "label-friends",
    "label-family",
    "label-personal",
    "label-other",
]);

export function getConversationLabelData(username) {
    try {
        const storedData = localStorage.getItem(
            getStorageKey(username)
        );

        if (!storedData) {
            return {
                labels: [],
                assignments: {},
            };
        }

        const parsedData = JSON.parse(storedData);

        const labels = Array.isArray(parsedData.labels)
            ? parsedData.labels.filter(
                (label) =>
                    label &&
                    typeof label.id === "string" &&
                    typeof label.name === "string" &&
                    typeof label.color === "string" &&
                    !LEGACY_DEFAULT_LABEL_IDS.has(label.id)
            )
            : [];

        const validLabelIds = new Set(
            labels.map((label) => label.id)
        );

        const rawAssignments =
            parsedData.assignments &&
            typeof parsedData.assignments === "object" &&
            !Array.isArray(parsedData.assignments)
                ? parsedData.assignments
                : {};

        const assignments = Object.fromEntries(
            Object.entries(rawAssignments).filter(
                ([, labelId]) => validLabelIds.has(labelId)
            )
        );

        return {
            labels,
            assignments,
        };
    } catch (error) {
        console.error(
            "Cannot load conversation label data:",
            error
        );

        return {
            labels: [],
            assignments: {},
        };
    }
}

export function saveConversationLabelData(username, data) {
    try {
        localStorage.setItem(
            getStorageKey(username),
            JSON.stringify({
                labels: Array.isArray(data.labels)
                    ? data.labels
                    : [],
                assignments: data.assignments || {},
            })
        );

        return true;
    } catch (error) {
        console.error(
            "Cannot save conversation label data:",
            error
        );

        return false;
    }
}

export function generateLabelId() {
    return crypto.randomUUID
        ? crypto.randomUUID()
        : `label-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
