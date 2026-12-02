import crossSummaryData from "../../../content/blog/xet-storage-tradeoffs/data/xet-cross-download-summary.json";
import uploadGbSummaryData from "../../../content/blog/xet-storage-tradeoffs/data/xet-upload-gb-summary.json";
import uploadSummaryData from "../../../content/blog/xet-storage-tradeoffs/data/xet-upload-summary.json";

type CrossSummary = {
  fixture: {
    edit_bytes: number;
    edit_region_bytes?: number;
    edit_regions?: number;
    new_path: string;
    old_path: string;
    size: number;
  };
  downloaded: {
    initial: DownloadPhase;
    "new-first": DownloadPhase;
    updated: DownloadPhase;
  };
};

type DownloadPhase = {
  lfs: {
    median_transfer_bytes: number;
    median_wall_ms: number;
  };
  xet: {
    median_transfer_bytes: number;
    median_wall_ms: number;
  };
};

const crossSummary = crossSummaryData as CrossSummary;

type UploadSummary = {
  comparison: {
    saving_vs_lfs: number;
    xet_uploaded_bytes: number;
    lfs_uploaded_bytes: number;
  };
  variants: {
    xet: {
      total_logical_bytes: number;
      total_uploaded_bytes: number;
      total_wall_ms: number;
      versions: Array<{
        version: number;
        logical_bytes: number;
        uploaded_bytes: number;
        new_bytes: number;
        shard_bytes_uploaded: number;
        deduped_bytes_by_local_dedup: number;
        deduped_bytes_by_global_dedup: number;
        wall_ms: number;
      }>;
    };
    lfs: {
      total_logical_bytes: number;
      total_uploaded_bytes: number;
      total_wall_ms: number;
      versions: Array<{
        version: number;
        logical_bytes: number;
        uploaded_bytes: number;
        wall_ms: number;
      }>;
    };
  };
};

const uploadSummary = uploadSummaryData as UploadSummary;
const uploadGbSummary = uploadGbSummaryData as UploadSummary;

const copy = {
  zh: {
    downloadPhase: "条件",
    downloadTransferXet: "Xet 传输 (MiB) ↓",
    downloadTransferLfs: "LFS bridge 传输 (MiB) ↓",
    downloadAria: "1 GiB 文件的直接 v2 与更新后 v2 完整下载",
    fresh: "直接下载 v2",
    updated: "先下载 v1，再下载 v2（只计 v2）",
    uploadScale: "文件规模",
    uploadVersion: "版本",
    uploadLogical: "逻辑量 (MiB)",
    uploadXetBytes: "Xet 上传 (MiB) ↓",
    uploadLfsBytes: "LFS 上传 (MiB) ↓",
    uploadSaving: "少传 (%) ↑",
    uploadXetTime: "Xet 耗时 (s) ↓",
    uploadLfsTime: "LFS 耗时 (s) ↓",
    uploadTimeRatio: "耗时比 Xet / LFS (×) ↓",
    uploadVersionsAria: "64 MiB 与 1 GiB 组逐版本上传量与耗时",
    uploadScaleAria: "64 MiB 与 1 GiB 三版上传对照",
    uploadTotal: "3 版合计",
  },
  en: {
    downloadPhase: "Condition",
    downloadTransferXet: "Xet transferred (MiB) ↓",
    downloadTransferLfs: "LFS bridge transferred (MiB) ↓",
    downloadAria: "Direct and post-update 1 GiB v2 downloads",
    fresh: "Direct v2 download",
    updated: "v2 after downloading v1 (v2 only)",
    uploadScale: "Fixture size",
    uploadVersion: "Version",
    uploadLogical: "Logical (MiB)",
    uploadXetBytes: "Xet uploaded (MiB) ↓",
    uploadLfsBytes: "LFS uploaded (MiB) ↓",
    uploadSaving: "Saved (%) ↑",
    uploadXetTime: "Xet time (s) ↓",
    uploadLfsTime: "LFS time (s) ↓",
    uploadTimeRatio: "Wall ratio Xet / LFS (×) ↓",
    uploadVersionsAria:
      "Per-version upload volume and time at 64 MiB and 1 GiB",
    uploadScaleAria: "Three-version upload at 64 MiB and 1 GiB",
    uploadTotal: "3-version total",
  },
};

function seconds(milliseconds: number): string {
  return (milliseconds / 1000).toFixed(2);
}

function downloadMebibytes(bytes: number): string {
  return (bytes / (1024 * 1024)).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatTableMebibytes(bytes: number): string {
  const value = bytes / (1024 * 1024);
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function XetE2eTable({ lang = "zh" }: { lang?: "en" | "zh" }) {
  const t = copy[lang];
  const rows = [
    { label: t.fresh, phase: crossSummary.downloaded["new-first"] },
    { label: t.updated, phase: crossSummary.downloaded.updated },
  ];
  return (
    <table className="xet-data-table" aria-label={t.downloadAria}>
      <thead>
        <tr>
          <th>{t.downloadPhase}</th>
          <th>{t.downloadTransferXet}</th>
          <th>{t.downloadTransferLfs}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ label, phase }) => (
          <tr key={label}>
            <td>{label}</td>
            <td>{downloadMebibytes(phase.xet.median_transfer_bytes)}</td>
            <td>{downloadMebibytes(phase.lfs.median_transfer_bytes)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function XetUploadTable({
  kind,
  lang = "zh",
}: {
  kind: "versions" | "scale";
  lang?: "en" | "zh";
}) {
  const t = copy[lang];
  type UploadRow = {
    scale: string;
    version: string;
    rowKind?: "total";
    logicalBytes: number;
    xetBytes: number;
    lfsBytes: number;
    xetTime: number;
    lfsTime: number;
  };
  const scaleRows = [
    ["64 MiB", uploadSummary] as const,
    ["1 GiB", uploadGbSummary] as const,
  ];
  const rows: UploadRow[] =
    kind === "scale"
      ? scaleRows.map(([scale, summary]) => ({
          scale,
          version: t.uploadTotal,
          rowKind: "total" as const,
          logicalBytes: summary.variants.xet.total_logical_bytes,
          xetBytes: summary.variants.xet.total_uploaded_bytes,
          lfsBytes: summary.variants.lfs.total_uploaded_bytes,
          xetTime: summary.variants.xet.total_wall_ms,
          lfsTime: summary.variants.lfs.total_wall_ms,
        }))
      : scaleRows.flatMap(([scale, summary]) => {
          const lfsVersions = new Map(
            summary.variants.lfs.versions.map(
              (row) => [row.version, row] as const,
            ),
          );
          return summary.variants.xet.versions.map((row) => {
            const lfsRow = lfsVersions.get(row.version);
            if (!lfsRow) {
              throw new Error(`Missing LFS version ${row.version} at ${scale}`);
            }
            return {
              scale,
              version: String(row.version + 1),
              rowKind: undefined,
              logicalBytes: row.logical_bytes,
              xetBytes: row.uploaded_bytes,
              lfsBytes: lfsRow.uploaded_bytes,
              xetTime: row.wall_ms,
              lfsTime: lfsRow.wall_ms,
            };
          });
        });

  return (
    <table
      className="xet-data-table"
      aria-label={kind === "scale" ? t.uploadScaleAria : t.uploadVersionsAria}
    >
      <thead>
        <tr>
          <th>{t.uploadScale}</th>
          <th>{t.uploadVersion}</th>
          <th>{t.uploadLogical}</th>
          <th>{t.uploadXetBytes}</th>
          <th>{t.uploadLfsBytes}</th>
          <th className="xet-key-column">{t.uploadSaving}</th>
          <th>{t.uploadXetTime}</th>
          <th>{t.uploadLfsTime}</th>
          <th className="xet-key-column">{t.uploadTimeRatio}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const saving = (1 - row.xetBytes / row.lfsBytes) * 100;
          return (
            <tr
              className={row.rowKind ? `xet-${row.rowKind}-row` : undefined}
              key={`${row.scale}-${row.version}`}
            >
              <td>{row.scale}</td>
              <td>{row.version}</td>
              <td>{formatTableMebibytes(row.logicalBytes)}</td>
              <td>{formatTableMebibytes(row.xetBytes)}</td>
              <td>{formatTableMebibytes(row.lfsBytes)}</td>
              <td
                className={`xet-key-column${
                  saving > 0 ? " xet-advantage" : " xet-negative"
                }`}
              >
                {saving.toFixed(2)}
              </td>
              <td>{seconds(row.xetTime)}</td>
              <td>{seconds(row.lfsTime)}</td>
              <td
                className={`xet-key-column${
                  row.xetTime < row.lfsTime ? " xet-advantage" : " xet-negative"
                }`}
              >
                {(row.xetTime / row.lfsTime).toFixed(2)}×
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
