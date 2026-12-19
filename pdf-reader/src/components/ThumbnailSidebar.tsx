import { useEffect, useRef, useState } from 'react';
import { PanelLeftClose } from 'lucide-react';
import { Page } from 'react-pdf';
import type { PageInfo, Rotation } from '../types';
import { getDisplayDimensions, getDisplayRotation } from '../pdf/geometry';
import { IconButton } from './IconButton';

interface ThumbnailSidebarProps {
  pages: PageInfo[];
  userRotation: Rotation;
  currentPage: number;
  onSelectPage: (pageNumber: number) => void;
  onClose: () => void;
}

const THUMB_WIDTH = 128;

/**
 * Lazily mounts thumbnail canvases as they approach the sidebar viewport.
 * Placeholders have the page's exact aspect ratio so scrolling stays stable.
 */
export function ThumbnailSidebar({
  pages,
  userRotation,
  currentPage,
  onSelectPage,
  onClose,
}: ThumbnailSidebarProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [renderedPages, setRenderedPages] = useState<Set<number>>(() => new Set());

  useEffect(() => {
    const root = scrollRef.current;
    if (!root) return;
    const elements = Array.from(root.querySelectorAll<HTMLElement>('[data-thumb-page]'));
    if (elements.length === 0) return;

    const reveal = (pageNumber: number) => {
      setRenderedPages((previous) => {
        if (previous.has(pageNumber)) return previous;
        const next = new Set(previous);
        next.add(pageNumber);
        return next;
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const pageNumber = Number((entry.target as HTMLElement).dataset.thumbPage);
          if (Number.isFinite(pageNumber)) reveal(pageNumber);
          observer.unobserve(entry.target);
        }
      },
      { root, rootMargin: '500px 0px', threshold: 0.01 },
    );

    for (const element of elements) observer.observe(element);
    return () => observer.disconnect();
  }, [pages]);

  useEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    const active = scroll.querySelector<HTMLElement>(`[data-thumb-page="${currentPage}"]`);
    if (!active) return;
    const scrollRect = scroll.getBoundingClientRect();
    const itemRect = active.getBoundingClientRect();
    const margin = 16;
    if (itemRect.top < scrollRect.top + margin || itemRect.bottom > scrollRect.bottom - margin) {
      const top =
        scroll.scrollTop +
        (itemRect.top - scrollRect.top) -
        Math.max(12, (scroll.clientHeight - itemRect.height) / 2);
      scroll.scrollTo({
        top: Math.max(0, top),
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'auto'
          : 'smooth',
      });
    }
  }, [currentPage, pages.length]);

  return (
    <aside className="thumbnail-sidebar" aria-label="Page thumbnails" data-testid="thumbnail-sidebar">
      <div className="thumbnail-sidebar__inner">
        <div className="sidebar-header">
          <span className="sidebar-heading">
            Pages <span className="sidebar-count">{pages.length}</span>
          </span>
          <IconButton
            icon={PanelLeftClose}
            label="Hide thumbnails"
            tooltip="Hide thumbnails"
            className="sidebar-close"
            onClick={onClose}
            tooltipAlign="left"
          />
        </div>
        <div className="thumbnail-scroll" ref={scrollRef} data-testid="thumbnail-scroll">
          {pages.map((page) => {
            const isActive = page.pageNumber === currentPage;
            const dims = getDisplayDimensions(page, userRotation);
            const height = Math.max(44, Math.round((THUMB_WIDTH * dims.height) / dims.width));
            const totalRotation = getDisplayRotation(page, userRotation);
            const shouldRender = renderedPages.has(page.pageNumber);
            return (
              <button
                key={page.pageNumber}
                type="button"
                className={`thumbnail-item${isActive ? ' is-active' : ''}`}
                aria-label={`Go to page ${page.pageNumber}${isActive ? ' (current page)' : ''}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectPage(page.pageNumber)}
                data-thumb-page={page.pageNumber}
              >
                <span
                  className="thumbnail-sheet"
                  style={{ width: THUMB_WIDTH, height }}
                  data-thumb-rendered={shouldRender ? 'true' : 'false'}
                >
                  {shouldRender ? (
                    <Page
                      pageNumber={page.pageNumber}
                      width={THUMB_WIDTH}
                      rotate={totalRotation}
                      renderTextLayer={false}
                      renderAnnotationLayer={false}
                      loading={<span className="thumbnail-loading" aria-hidden="true" />}
                      error={<span className="thumbnail-error">Page unavailable</span>}
                    />
                  ) : (
                    <span className="thumbnail-placeholder" aria-hidden="true">
                      {page.pageNumber}
                    </span>
                  )}
                </span>
                <span className="thumbnail-number">{page.pageNumber}</span>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
