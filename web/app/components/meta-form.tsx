// Forms generated from FormField metadata. Nothing here knows which form it is drawing: labels, input
// types, required markers, limits, combo-box sources, cascades and conditional fields all come from the
// database, and the server validates the submission against the same rows. The caller owns the
// mutation; this component shows its field messages.
import { WarningCircleIcon } from "@phosphor-icons/react"
import { useQueries, useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"

import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { Button } from "~/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "~/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select"
import { Skeleton } from "~/components/ui/skeleton"
import { Spinner } from "~/components/ui/spinner"
import { Textarea } from "~/components/ui/textarea"
import { isApiError } from "~/lib/api"
import { formQuery, lookupQuery } from "~/lib/queries"
import type { FormField } from "~/lib/types"

const PLACEHOLDER = /\{([a-z][a-z0-9_]*)\}/g

type Values = Record<string, string>
export type InitialValues = Record<string, string | number | null | undefined>

// A list that depends on another field, such as REGION_{country}, is read for that field's value.
function domain(field: FormField, values: Values) {
  return (field.lookup ?? "").replace(PLACEHOLDER, (_, other: string) => values[other] ?? "")
}

function dependsOn(field: FormField, name: string) {
  return (field.lookup ?? "").includes(`{${name}}`)
}

interface MetaFormProps {
  code: string
  initialValues?: InitialValues
  submitLabel: string
  pending: boolean
  error: unknown
  onSubmit: (values: Values) => void
  onCancel?: () => void
}

export function MetaForm(props: MetaFormProps) {
  const form = useQuery(formQuery(props.code))
  if (form.isPending) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-2/3" />
      </div>
    )
  }
  if (form.isError) return <FormProblem error={form.error} />
  return <MetaFormFields {...props} fields={form.data} />
}

function MetaFormFields({ code, fields, initialValues = {}, submitLabel, pending, error, onSubmit, onCancel }: MetaFormProps & { fields: FormField[] }) {
  const [values, setValues] = useState<Values>(() =>
    Object.fromEntries(fields.map((f) => [f.name, initialValues[f.name] === null || initialValues[f.name] === undefined ? "" : String(initialValues[f.name])]))
  )
  const selects = fields.filter((f) => f.type === "SELECT")
  // Editable lists offer active values; a read-only value is decoded with retired values included.
  const lists = useQueries({ queries: selects.map((f) => lookupQuery(domain(f, values), f.read_only)) })
  const options = (field: FormField) => lists[selects.indexOf(field)]?.data
  const visible = (field: FormField) => !field.show_when || values[field.show_when.field] === field.show_when.value
  // Without a list for the current choice (a country with no states), a dependent list is optional,
  // as the server and the database treat it.
  const required = (field: FormField) =>
    field.required && !field.read_only && !(field.type === "SELECT" && (field.lookup ?? "").includes("{") && options(field)?.length === 0)

  const fieldErrors = isApiError(error) ? (error.payload.fields ?? {}) : {}
  const shown = new Set(fields.filter((f) => visible(f) && !f.read_only).map((f) => f.name))
  const unmatched = Object.entries(fieldErrors).filter(([name]) => !shown.has(name))
  const firstInvalid = fields.find((f) => shown.has(f.name) && fieldErrors[f.name])?.name

  // After a refused submission, the first field to fix gets the focus.
  useEffect(() => {
    if (firstInvalid) document.getElementById(`${code}-${firstInvalid}`)?.focus()
  }, [error, firstInvalid, code])

  const change = (name: string, value: string) => {
    // A list that depends on this field starts over when it changes (a new country's states).
    const reset = Object.fromEntries(fields.filter((f) => dependsOn(f, name)).map((f) => [f.name, ""]))
    setValues({ ...values, ...reset, [name]: value })
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit(Object.fromEntries(fields.filter((f) => !f.read_only && visible(f)).map((f) => [f.name, values[f.name] ?? ""])))
      }}
    >
      <FieldGroup className="gap-4">
        {fields.filter(visible).map((field) => {
          const id = `${code}-${field.name}`
          const message = fieldErrors[field.name]
          return (
            <Field key={field.name} data-invalid={message ? true : undefined}>
              <FieldLabel htmlFor={id}>
                {field.label}
                {required(field) ? <span className="text-destructive">*</span> : null}
              </FieldLabel>
              {field.read_only ? (
                <p id={id} className="text-xs">
                  {options(field)?.find((o) => o.code === values[field.name])?.description ?? values[field.name]}
                </p>
              ) : (
                <Control id={id} field={field} value={values[field.name] ?? ""} invalid={Boolean(message)} options={options(field)} required={required(field)} onChange={change} />
              )}
              {field.help ? <FieldDescription>{field.help}</FieldDescription> : null}
              {message ? <FieldError>{message}</FieldError> : null}
            </Field>
          )
        })}
        {isApiError(error) && (!Object.keys(fieldErrors).length || unmatched.length) ? <FormProblem error={error} extra={unmatched.map(([, m]) => m)} /> : null}
        <div className="flex gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? <Spinner data-icon="inline-start" /> : null}
            {submitLabel}
          </Button>
          {onCancel ? (
            <Button type="button" variant="outline" onClick={onCancel}>
              Close
            </Button>
          ) : null}
        </div>
      </FieldGroup>
    </form>
  )
}

function Control({
  id,
  field,
  value,
  invalid,
  options,
  required,
  onChange,
}: {
  id: string
  field: FormField
  value: string
  invalid: boolean
  options: { code: string; description: string }[] | undefined
  required: boolean
  onChange: (name: string, value: string) => void
}) {
  if (field.type === "SELECT") {
    const items = [{ value: null, label: required ? "Choose…" : "(none)" }, ...(options ?? []).map((o) => ({ value: o.code, label: o.description }))]
    return (
      <Select items={items} value={value || null} onValueChange={(next) => onChange(field.name, (next as string | null) ?? "")}>
        <SelectTrigger id={id} className="w-full" aria-invalid={invalid || undefined}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {items.map((item) => (
              <SelectItem key={item.value ?? ""} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    )
  }
  if (field.type === "TEXTAREA") {
    return (
      <Textarea
        id={id}
        name={field.name}
        value={value}
        maxLength={field.max_length ?? undefined}
        aria-invalid={invalid || undefined}
        onChange={(event) => onChange(field.name, event.target.value)}
      />
    )
  }
  const integer = field.type === "INTEGER"
  return (
    <Input
      id={id}
      name={field.name}
      value={value}
      type={integer ? "number" : field.type === "EMAIL" ? "email" : field.type === "PASSWORD" ? "password" : "text"}
      step={integer ? 1 : undefined}
      min={integer ? (field.min ?? undefined) : undefined}
      max={integer ? (field.max ?? undefined) : undefined}
      inputMode={field.type === "MONEY" ? "decimal" : undefined}
      maxLength={field.max_length ?? undefined}
      autoComplete={field.type === "PASSWORD" ? "new-password" : "off"}
      spellCheck={false}
      aria-invalid={invalid || undefined}
      onChange={(event) => onChange(field.name, event.target.value)}
    />
  )
}

function FormProblem({ error, extra = [] }: { error: unknown; extra?: string[] }) {
  const payload = isApiError(error) ? error.payload : null
  return (
    <Alert variant="destructive">
      <WarningCircleIcon />
      <AlertTitle>{payload?.message ?? String(error)}</AlertTitle>
      <AlertDescription>{[...extra, payload?.action, payload?.reference ? `Reference ${payload.reference}` : null].filter(Boolean).join(" ")}</AlertDescription>
    </Alert>
  )
}

// A metadata form in a modal dialog. Closing the dialog discards what was typed.
export function MetaFormDialog({
  title,
  description,
  open,
  onOpenChange,
  ...form
}: Omit<MetaFormProps, "onCancel"> & { title: string; description?: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <MetaForm {...form} onCancel={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}
