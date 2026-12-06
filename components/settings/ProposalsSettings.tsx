"use client";

import { ChevronDown } from "lucide-react";
import type { ProposalsSettingsForm } from "./SettingsDetials";

const labelClass = "mb-2 block text-sm font-semibold text-[#969798]";
const inputClass =
  "h-10 w-full rounded-md border border-[#e4e4e4] bg-white px-3 text-sm text-[#222628] outline-none focus:border-primary focus:ring-1 focus:ring-primary/20";
const selectClass = inputClass + " appearance-none pr-8";

// A hover hint. It sits inside a <label>, so it stays out of the label's accessible name.
const InfoDot = ({ hint }: { hint: string }) => (
  <span
    title={hint}
    aria-hidden="true"
    className="inline-flex h-3.5 w-3.5 cursor-help items-center justify-center rounded-full bg-[#7b7ec8] text-[10px] font-bold text-white"
  >
    i
  </span>
);

const SelectCaret = () => (
  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-primary">
    <ChevronDown size={20} />
  </span>
);

type ProposalsSettingsProps = {
  value: ProposalsSettingsForm;
  onChange: (next: ProposalsSettingsForm) => void;
};

const ProposalsSettings = ({ value, onChange }: ProposalsSettingsProps) => {
  return (
    <section className="rounded-md border border-[#e4e4e4] bg-white px-5 py-6 md:px-8">
      <h2 className="md:text-[26px] font-semibold leading-none text-[#222628]">
        Proposals
      </h2>

      <div className="mt-8 grid grid-cols-1 gap-x-7 gap-y-6 md:grid-cols-2">
        <div>
          <label htmlFor="proposalLanguage" className={labelClass}>
            Proposal Language
          </label>
          <div className="relative">
            <select
              id="proposalLanguage"
              value={value.proposalLanguage}
              onChange={(e) =>
                onChange({ ...value, proposalLanguage: e.target.value })
              }
              className={selectClass}
            >
              <option>English</option>
              {/* <option>Spanish</option>
              <option>French</option> */}
            </select>
            <SelectCaret />
          </div>
        </div>

        <div>
          <label htmlFor="defaultCurrency" className={labelClass}>
            Default Currency
          </label>
          <input
            id="defaultCurrency"
            value={value.defaultCurrency}
            onChange={(e) =>
              onChange({ ...value, defaultCurrency: e.target.value })
            }
            className={inputClass}
          />
        </div>

        <div>
          <label
            htmlFor="expiryDate"
            className="mb-2 flex items-center justify-between text-sm font-semibold text-[#969798]"
          >
            <span>Proposal Expiry Date</span>
            <InfoDot hint="How long a proposal stays open after you send it. None means it doesn't expire." />
          </label>
          <div className="relative">
            <select
              id="expiryDate"
              value={value.expiryDate}
              onChange={(e) =>
                onChange({ ...value, expiryDate: e.target.value })
              }
              className={selectClass}
            >
              <option>None</option>
              <option>7 Days</option>
              <option>14 Days</option>
              <option>30 Days</option>
            </select>
            <SelectCaret />
          </div>
        </div>

        <div>
          <label htmlFor="priceSeparator" className={labelClass}>
            Price Separator
          </label>
          <div className="relative">
            <select
              id="priceSeparator"
              value={value.priceSeparator}
              onChange={(e) =>
                onChange({ ...value, priceSeparator: e.target.value })
              }
              className={selectClass}
            >
              <option>NONE</option>
              <option>,</option>
              <option>.</option>
            </select>
            <SelectCaret />
          </div>
        </div>

        <div>
          <label htmlFor="decimalPrecision" className={labelClass}>
            Decimal Precision
          </label>
          <div className="relative">
            <select
              id="decimalPrecision"
              value={value.decimalPrecision}
              onChange={(e) =>
                onChange({ ...value, decimalPrecision: e.target.value })
              }
              className={selectClass}
            >
              <option>0</option>
              <option>1</option>
              <option>2</option>
              <option>3</option>
            </select>
            <SelectCaret />
          </div>
        </div>

        <div>
          <label className={labelClass}>Contact Buttons</label>
          <div className="space-y-4 rounded-md border border-[#e4e4e4] bg-[#f5f6f8] p-3">
            <div>
              <label className="mb-2 flex items-center gap-2 text-sm font-medium text-[#969798]">
                <input
                  type="checkbox"
                  checked={value.contacts.email.enabled}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      contacts: {
                        ...value.contacts,
                        email: {
                          ...value.contacts.email,
                          enabled: e.target.checked,
                        },
                      },
                    })
                  }
                  className="h-3.5 w-3.5 rounded border-[#cfd4dd] text-[#218ccb] focus:ring-1 focus:ring-[#218ccb]/30"
                />
                Email
              </label>
              <input
                className={inputClass + " bg-white"}
                value={value.contacts.email.value}
                onChange={(e) =>
                  onChange({
                    ...value,
                    contacts: {
                      ...value.contacts,
                      email: {
                        ...value.contacts.email,
                        value: e.target.value,
                      },
                    },
                  })
                }
                disabled={!value.contacts.email.enabled}
              />
            </div>

            <div>
              <label className="mb-2 flex items-center justify-between text-sm font-medium text-[#969798]">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={value.contacts.call.enabled}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        contacts: {
                          ...value.contacts,
                          call: {
                            ...value.contacts.call,
                            enabled: e.target.checked,
                          },
                        },
                      })
                    }
                    className="h-3.5 w-3.5 rounded border-[#cfd4dd] text-[#218ccb] focus:ring-1 focus:ring-[#218ccb]/30"
                  />
                  Call
                </span>
                <InfoDot hint="The phone number shown on your proposals when Call is on." />
              </label>
              <input
                className={inputClass + " bg-white"}
                value={value.contacts.call.value}
                onChange={(e) =>
                  onChange({
                    ...value,
                    contacts: {
                      ...value.contacts,
                      call: {
                        ...value.contacts.call,
                        value: e.target.value,
                      },
                    },
                  })
                }
                disabled={!value.contacts.call.enabled}
              />
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="downloadPreview" className={labelClass}>
              Enable Download In Preview
            </label>
            <div className="relative">
              <select
                id="downloadPreview"
                value={value.downloadPreview}
                onChange={(e) =>
                  onChange({ ...value, downloadPreview: e.target.value })
                }
                className={selectClass}
              >
                <option>Yes</option>
                <option>No</option>
              </select>
              <SelectCaret />
            </div>
          </div>

          <div>
            <label
              htmlFor="teammateEmail"
              className="mb-2 flex items-center justify-between text-sm font-semibold text-[#969798]"
            >
              <span>Send Signed Proposal To Teammate</span>
              <InfoDot hint="This teammate is added automatically as a recipient when you email a proposal. Saved with the other settings." />
            </label>
            {/* The Save button saves this with the rest of the settings. A separate "Add"
                button here did nothing, so it is gone. */}
            <input
              id="teammateEmail"
              className={inputClass}
              placeholder="example@email.com"
              value={value.teammateEmail}
              onChange={(e) =>
                onChange({ ...value, teammateEmail: e.target.value })
              }
            />
          </div>

         
        </div>
      </div>
    </section>
  );
};

export default ProposalsSettings;
