import { memo, useCallback } from "react";
import { ChevronRight, FolderPlus, RefreshCw } from "lucide-react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { useAppStore } from "../../stores/appStore";
import { getFileIcon } from "../../lib/fileIcons";
import { basename, cx, sortNodes } from "../../lib/utils";
import type { FileNode } from "../../types";

function FileTreeItem({
  node,
  depth,
}: {
  node: FileNode;
  depth: number;
}) {
  const expanded = useAppStore((s) => s.expanded);
  const expandedOpen = useAppStore((s) => s.expandedOpen);
  const toggleFolder = useAppStore((s) => s.toggleFolder);
  const openFile = useAppStore((s) => s.openFile);
  const setOpenFilePath = useAppStore((s) => s.setOpenFilePath);
  const openFilePath = useAppStore((s) => s.openFilePath);

  const isOpen = expandedOpen.has(node.path);
  const children = expanded[node.path];
  const isSelected = !node.is_directory && openFilePath === node.path;

  const onClick = useCallback(() => {
    if (node.is_directory) {
      toggleFolder(node.path);
    } else {
      openFile(node.path);
      setOpenFilePath(node.path);
    }
  }, [node, toggleFolder, openFile, setOpenFilePath]);

  const { Icon, color } = getFileIcon(node.name, node.is_directory, isOpen);

  return (
    <>
      <button
        onClick={onClick}
        className={cx(
          "group w-full flex items-center gap-1.5 pr-3 py-[5px] text-[13px] text-left",
          "hover:bg-white/[0.04] cursor-pointer select-none",
          isSelected && "bg-[#094771] hover:bg-[#094771] text-white"
        )}
        style={{ paddingLeft: 10 + depth * 14 }}
        title={node.path}
      >
        {node.is_directory ? (
          <ChevronRight
            size={12}
            className={cx(
              "shrink-0 text-white/50 transition-transform",
              isOpen && "rotate-90"
            )}
          />
        ) : (
          <span className="w-3 shrink-0" />
        )}
        <Icon size={14} className="shrink-0" style={{ color }} />
        <span className="truncate text-white/85 group-hover:text-white">
          {node.name}
        </span>
      </button>
      {node.is_directory && isOpen && children && (
        <>
          {sortNodes(children).map((child) => (
            <FileTreeItem key={child.path} node={child} depth={depth + 1} />
          ))}
          {children.length === 0 && (
            <div
              className="text-[11px] text-white/30 italic py-0.5"
              style={{ paddingLeft: 8 + (depth + 1) * 14 + 16 }}
            >
              empty
            </div>
          )}
        </>
      )}
    </>
  );
}

const FileTreeItemMemo = memo(FileTreeItem);

export function FileExplorer() {
  const workspace = useAppStore((s) => s.workspace);
  const rootFiles = useAppStore((s) => s.rootFiles);
  const selectWorkspace = useAppStore((s) => s.selectWorkspace);
  const refreshWorkspace = useAppStore((s) => s.refreshWorkspace);

  const handleOpenFolder = useCallback(async () => {
    try {
      const selected = await openDialog({ directory: true, multiple: false });
      if (selected && typeof selected === "string") {
        await selectWorkspace(selected);
      }
    } catch (e) {
      console.error("openFolder failed:", e);
    }
  }, [selectWorkspace]);

  if (!workspace) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center">
        <FolderPlus size={28} className="text-white/30 mb-3" />
        <div className="text-[13px] text-white/60 mb-1">No folder opened</div>
        <div className="text-[11px] text-white/40 mb-4">
          Open a workspace to start coding with the AI.
        </div>
        <button
          onClick={handleOpenFolder}
          className="px-3 py-1.5 text-[12px] rounded-md bg-[#4a9eff] hover:bg-[#63aefc] text-white font-medium transition-colors"
        >
          Open Folder
        </button>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col min-h-0">
      <div className="h-10 flex items-center justify-between pl-3 pr-2 border-b border-[var(--color-border)] shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="text-[11px] font-semibold uppercase tracking-wider text-white/55 truncate"
            title={workspace}
          >
            {basename(workspace) || workspace}
          </span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <IconBtn title="Refresh" onClick={refreshWorkspace}>
            <RefreshCw size={13} />
          </IconBtn>
          <IconBtn title="Change folder" onClick={handleOpenFolder}>
            <FolderPlus size={13} />
          </IconBtn>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto py-2">
        {rootFiles.length === 0 ? (
          <div className="text-center text-white/40 text-[12px] py-6">Empty folder</div>
        ) : (
          sortNodes(rootFiles).map((node) => (
            <FileTreeItemMemo key={node.path} node={node} depth={0} />
          ))
        )}
      </div>
    </div>
  );
}

function IconBtn({
  children,
  onClick,
  title,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      className="p-1 rounded text-white/50 hover:text-white hover:bg-white/10 transition-colors"
    >
      {children}
    </button>
  );
}
