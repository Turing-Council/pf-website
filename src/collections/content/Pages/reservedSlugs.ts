import type { RowField, TextField, TextFieldSingleValidation } from 'payload'

// Top-level URL segments that belong to application routes. A CMS page with one of these
// slugs would be shadowed by the route (or would shadow it), so editors may not use them.
export const RESERVED_SLUGS = ['admin', 'api', 'council', 'next', 'posts', 'search'] as const

/** Use as `slugField({ overrides: rejectReservedSlugs })`. */
export const rejectReservedSlugs = (field: RowField): RowField => {
  const slugField = field.fields.find(
    (f): f is TextField => 'name' in f && f.name === 'slug' && f.type === 'text',
  )

  if (slugField) {
    const originalValidate = slugField.validate
    const validate: TextFieldSingleValidation = (value, options) => {
      if (typeof value === 'string' && (RESERVED_SLUGS as readonly string[]).includes(value)) {
        return `"${value}" is reserved for the application. Choose another slug.`
      }
      return originalValidate ? (originalValidate as TextFieldSingleValidation)(value, options) : true
    }
    slugField.validate = validate
  }

  return field
}
