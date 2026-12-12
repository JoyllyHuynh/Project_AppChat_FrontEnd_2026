export const userService = {
  getFriends: async () => {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve([
          { id: 1, name: 'Nguyễn Văn A', status: 'online', avatar: '' },
          { id: 2, name: 'Trần Thị B', status: 'offline', avatar: '' },
        ]);
      }, 500);
    });
  },

  searchUsers: async (keyword) => {
    return new Promise((resolve) => {
      setTimeout(() => {
        const mockAllUsers = [
            { id: 1, name: 'Nguyễn Văn A', status: 'online', avatar: '' },
            { id: 2, name: 'Trần Thị B', status: 'offline', avatar: '' },
            { id: 3, name: 'Lê Văn C', status: 'online', avatar: '' },
        ];
        const result = mockAllUsers.filter(u => u.name.toLowerCase().includes(keyword.toLowerCase()));
        resolve(result);
      }, 300);
    });
  }
};