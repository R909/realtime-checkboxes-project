export function socketAuth(socket, next) {
  try {
    const token = socket.handshake.auth.token;

    if (!token) {
      return next(new Error("Unauthorized"));
    }

    socket.user = {
      id: token
    };

    next();
  } catch (error) {
    next(new Error("Unauthorized"));
  }
}
