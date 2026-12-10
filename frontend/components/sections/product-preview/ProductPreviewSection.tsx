"use client";

import type { ComponentType } from "react";

import { Container } from "@/components/common/Container";
import {
  DashboardMock,
  InvoiceMock,
  ProjectDetailsMock,
  ProjectsTableMock,
  TaskBoardMock,
} from "@/components/mockups";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PRODUCT_TABS } from "@/constants/content";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import {
  selectActiveProductTab,
  setActiveProductTab,
} from "@/redux/slices/uiSlice";
import type { ProductTabId } from "@/types";

function InvoicingPreview() {
  return (
    <div className="mx-auto max-w-md">
      <InvoiceMock />
    </div>
  );
}

/** Which mockup to show for each product tab. */
const PREVIEW_BY_TAB: Record<ProductTabId, ComponentType> = {
  crm: ProjectDetailsMock,
  invoicing: InvoicingPreview,
  scheduling: ProjectsTableMock,
  proposals: DashboardMock,
  tasks: TaskBoardMock,
};

export function ProductPreviewSection() {
  const dispatch = useAppDispatch();
  const activeTab = useAppSelector(selectActiveProductTab);

  return (
    <section id="product" className="pb-6">
      <Container>
        <Tabs
          value={activeTab}
          onValueChange={(value) => dispatch(setActiveProductTab(value as ProductTabId))}
          className="items-center gap-6"
        >
          <TabsList className="h-auto! flex-wrap justify-center gap-1 bg-transparent p-0">
            {PRODUCT_TABS.map(({ id, label, icon: Icon }) => (
              <TabsTrigger
                key={id}
                value={id}
                className="h-8 flex-none rounded-full px-3 text-xs text-ink-muted data-active:bg-surface data-active:text-ink data-active:shadow-none!"
              >
                <Icon aria-hidden />
                {label}
              </TabsTrigger>
            ))}
          </TabsList>

          <div className="w-full rounded-[28px] bg-gradient-to-br from-brand-purple-soft via-[#dcbcfa] to-brand-purple p-3 sm:p-6 md:p-10">
            {PRODUCT_TABS.map(({ id }) => {
              const Preview = PREVIEW_BY_TAB[id];
              return (
                <TabsContent
                  key={id}
                  value={id}
                  className="animate-in duration-300 fade-in-0 slide-in-from-bottom-2"
                >
                  <Preview />
                </TabsContent>
              );
            })}
          </div>
        </Tabs>
      </Container>
    </section>
  );
}
