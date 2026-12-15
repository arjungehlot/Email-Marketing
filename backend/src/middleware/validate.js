import { HttpError } from '../utils/helpers.js';

// validate(schema, 'body' | 'query' | 'params') - replaces the property with the parsed (coerced / stripped) value
export const validate = (schema, part = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[part]);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    return next(new HttpError(422, details[0] ? `${details[0].path ? details[0].path + ': ' : ''}${details[0].message}` : 'Validation failed', details));
  }
  req[part] = result.data;
  next();
};
