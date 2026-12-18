import { App, Modal, Setting } from 'obsidian';
import { isChinese, t } from './i18n';

/**
 * What changed in the release the user just updated to.
 *
 * The notes live IN the plugin rather than being fetched from GitHub: no
 * network request is needed and it works offline. Only the CURRENT release is
 * listed - the dialog is shown once, right after an update, so notes for older
 * versions would never be read.
 *
 * Update WHATS_NEW_VERSION and WHATS_NEW together when cutting a release; the
 * text mirrors RELEASE_NOTES.md.
 */
export const WHATS_NEW_VERSION = '1.0.102';

/**
 * English and Chinese side by side in one entry, so a translation cannot be
 * forgotten when a line is added.
 */
interface WhatsNewEntry {
    en: string;
    zh: string;
}

const WHATS_NEW: WhatsNewEntry[] = [
    {
        en: 'Buttons and badges that change state no longer resize toolbars or squeeze the surrounding layout: the child-card button turns red at a fixed 26x26 size (its failing score stays in the tooltip and reset menu), the countdown capsule keeps the same width and height while it turns orange or red and shows +0.5/+1 in a small tag attached below it, and the record, mixed-up mark, browse sort, and page-tab buttons reserve space for their changing labels or arrows.',
        zh: '会动态切换状态的按钮和徽标不再撑宽工具栏或挤压布局：建子卡按钮变红时保持固定 26×26 尺寸（失败分仍可在悬停提示和重新计数菜单查看），计时胶囊变橙、变红以及在下方附加小标签显示 +0.5/+1 时宽度和高度保持不变，录音、记混卡标记、浏览排序表头和页面导航按钮也会预先为变化的文案、次数或箭头保留空间。',
    },
    {
        en: 'Opening a recall path or differentiation point near the bottom of the answer now scrolls the reading pane down automatically: short notes scroll just enough to show the whole opened note, while notes taller than the pane bring their heading back to the top so reading starts at the beginning. Closing a note leaves the scroll position alone.',
        zh: '在答案底部展开路径点或鉴别点时，阅读区域现在会自动向下滚动：短笔记会刚好滚动到展开内容完整可见，内容超过一屏的长笔记会把标题带回顶部从头显示；收起笔记不会改变当前滚动位置。',
    },
];

export class WhatsNewModal extends Modal {
    constructor(app: App, private readonly version: string) {
        super(app);
    }

    onOpen(): void {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.addClass('fakecard-whats-new');
        contentEl.createEl('h2', { text: `${t('whatsNew.title')} · ${this.version}` });

        const chinese = isChinese();
        const list = contentEl.createEl('ul');
        list.addClass('fakecard-whats-new-list');
        for (const entry of WHATS_NEW) {
            list.createEl('li', { text: chinese ? entry.zh : entry.en });
        }

        new Setting(contentEl)
            .addButton((button) => button
                .setButtonText(t('whatsNew.notes'))
                .onClick(() => {
                    window.open(
                        `https://github.com/godfatherlg/fakecard/releases/tag/${this.version}`,
                        '_blank',
                    );
                }))
            .addButton((button) => button
                .setButtonText(t('whatsNew.close'))
                .setCta()
                .onClick(() => this.close()));
    }

    onClose(): void {
        this.contentEl.empty();
    }
}
