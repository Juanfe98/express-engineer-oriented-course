// Custom request logger middleware.
// Attaches startTime to req so downstream middleware can measure duration.
// Logs after response finishes (not before) to capture status code and duration.

const requestLogger = (req, res, next) => {
  req.startTime = Date.now();

  // res 'finish' fires after Express sends the last byte of the response
  res.on("finish", () => {
    const duration = Date.now() - req.startTime;
    const timestamp = new Date().toISOString();
    console.log(
      `[${timestamp}] ${req.method} ${req.path} → ${res.statusCode} (${duration}ms)`
    );
  });

  next();
};

export default requestLogger;
