export function ok(req, res, data, status = 200) {
  return res.status(status).json({
    success: true,
    data,
    requestId: req.requestId,
  });
}

export function fail(req, res, code, message, status = 400) {
  return res.status(status).json({
    success: false,
    error: {
      code,
      message,
    },
    requestId: req.requestId,
  });
}

export function notFound(req, res, message = 'Not found') {
  return res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message,
    },
    requestId: req.requestId,
  });
}
