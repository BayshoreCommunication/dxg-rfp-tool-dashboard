"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef } from "react";
import CompanyLogoField from "./CompanyLogoField";
import type { BrandingSettingsForm } from "./SettingsDetials";

const isHexColor = (value: string) => /^#([0-9A-Fa-f]{6})$/.test(value);
const isObjectUrl = (value?: string | null) =>
  Boolean(value && value.startsWith("blob:"));

const labelClass = "mb-2 block text-sm font-semibold text-[#969798]";
const inputClass =
  "h-10 w-full rounded-md border border-[#e4e4e4] bg-white px-3 text-sm text-[#222628] outline-none focus:border-primary focus:ring-1 focus:ring-primary/20";

type BrandingSettingsProps = {
  value: BrandingSettingsForm;
  onChange: (next: BrandingSettingsForm) => void;
  onLogoFileSelected?: (file: File | null) => void;
};

const BrandingSettings = ({
  value,
  onChange,
  onLogoFileSelected,
}: BrandingSettingsProps) => {
  const signaturePickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (isObjectUrl(value.logoFile)) {
        URL.revokeObjectURL(value.logoFile as string);
      }
    };
  }, [value.logoFile]);

  const handleLogoAccepted = (file: File) => {
    if (isObjectUrl(value.logoFile)) {
      URL.revokeObjectURL(value.logoFile as string);
    }
    onChange({ ...value, logoFile: URL.createObjectURL(file) });
    onLogoFileSelected?.(file);
  };

  // Clears the saved logo as well as a pending one: the next save stores no logo.
  const handleLogoRemove = () => {
    if (isObjectUrl(value.logoFile)) {
      URL.revokeObjectURL(value.logoFile as string);
    }
    onChange({ ...value, logoFile: null });
    onLogoFileSelected?.(null);
  };

  const handleHexChange = (
    value: string,
    setter: (nextValue: string) => void,
    fallback: string,
  ) => {
    const upper = value.toUpperCase();
    if (isHexColor(upper)) {
      setter(upper);
      return;
    }
    if (upper.length === 7) {
      setter(fallback);
    }
  };

  return (
    <section className="rounded-md border border-[#e4e4e4] bg-white px-5 py-6 md:px-8">
      <h2 className="md:text-[26px] font-semibold leading-none text-[#222628]">
        Branding
      </h2>

      <div className="mt-8 grid grid-cols-1 gap-x-7 md:grid-cols-2">
        <CompanyLogoField
          logoUrl={value.logoFile}
          onFileAccepted={handleLogoAccepted}
          onRemove={handleLogoRemove}
          labelClassName={labelClass}
        />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-x-7 gap-y-6 md:grid-cols-2">
        <div>
          <label htmlFor="brandName" className={labelClass}>
            Brand Name<span className="text-[#ef5f79]">*</span>
          </label>
          <input
            id="brandName"
            value={value.brandName}
            onChange={(e) => onChange({ ...value, brandName: e.target.value })}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="defaultFont" className={labelClass}>
            Default Proposal Font
          </label>
          <div className="relative">
            <select
              id="defaultFont"
              value={value.defaultFont}
              onChange={(e) =>
                onChange({ ...value, defaultFont: e.target.value })
              }
              className={inputClass + " appearance-none pr-8"}
            >
              <option>Poppins</option>
              <option>Inter</option>
              <option>Roboto</option>
            </select>
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-primary">
              <ChevronDown size={20} />
            </span>
          </div>
        </div>

        <div className="">
          <div>
            <label htmlFor="signatureColor" className={labelClass}>
              Signature Color
            </label>
            <div className="flex h-10 items-center gap-2 rounded-md border border-[#e4e4e4] bg-white px-2 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/20">
              <button
                type="button"
                onClick={() => signaturePickerRef.current?.click()}
                className="h-6 w-6 rounded-sm border border-[#ccd3df]"
                style={{ backgroundColor: value.signatureColor }}
                aria-label="Select signature button color"
              />
              <input
                id="signatureColor"
                value={value.signatureColor}
                onChange={(e) =>
                  handleHexChange(
                    e.target.value,
                    (nextValue) =>
                      onChange({ ...value, signatureColor: nextValue }),
                    "#2FC6F5",
                  )
                }
                className="w-full text-sm font-medium text-[#222628] outline-none"
              />
            </div>
            <input
              ref={signaturePickerRef}
              type="color"
              value={value.signatureColor}
              onChange={(e) =>
                onChange({
                  ...value,
                  signatureColor: e.target.value.toUpperCase(),
                })
              }
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
            />
          </div>

        </div>
      </div>
    </section>
  );
};

export default BrandingSettings;
