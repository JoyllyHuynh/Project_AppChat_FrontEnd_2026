import { joinRoom, createChatRoom, sendRoomChatMessage, getRoomChatMessages } from "./chatSocketService";

const ROOM = "webchat_uploadAvatar_Group12_T2-T6";

const ensureInRoom = async () => {
    try {
        await joinRoom(ROOM);
        return "joined existing room";
    } catch {
        await createChatRoom(ROOM);
        return "created new room";
    }
};

window.testAvatarRoom = async ({ send = true } = {}) => {
    const report = { room: ROOM };

    report.step1 = await ensureInRoom();

    if (send) {
        const mes = `[avatar]https://res.cloudinary.com/test/${Date.now()}.jpg`;
        await sendRoomChatMessage(ROOM, mes);
        report.sent = mes;
    }

    await new Promise((resolve) => setTimeout(resolve, 500));

    const { messages, members } = await getRoomChatMessages(ROOM, 1);
    report.members = (members || []).map((m) => m.name);
    report.messages = messages.map((m) => ({
        sender: m.name,
        mes: m.mes,
        createAt: m.createAt,
    }));

    console.table(report.messages);
    return report;
};