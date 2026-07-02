export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: { code: 'NOT_FOUND', message: 'Route not found' },
    requestId: req.requestId,
  });
}

export function errorHandler(err, req, res, _next) {
  const status = err.statusCode ?? 500;
  const message = err.message ?? 'Internal server error';
  res.status(status).json({
    success: false,
    error: { code: err.code ?? 'INTERNAL_ERROR', message },
    requestId: req.requestId,
  });
}
