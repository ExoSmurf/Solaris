import { Fragment, useLayoutEffect, useRef } from 'react';
import type { ComponentProps } from 'react';
import { findLabel } from '../../lib/brief.ts';
import styles from './BriefField.module.css';

interface Props extends Omit<ComponentProps<'textarea'>, 'value'> {
    value: string;
    /** Lines that the page wrote at the top. */
    note: string;
    isShown: boolean;
}

/**
 * The field with the brief, where the labels have other colors than what the client writes. A text field has only one color,
 * so its letters are transparent, and the same text lies under it in colors. The chosen renders and the world are seen over the field,
 * so it starts from the questions under them.
 */
export function BriefField({ value, note, isShown, ...rest }: Props) {
    const field = useRef<HTMLTextAreaElement>(null);
    const colors = useRef<HTMLDivElement>(null);

    function followScroll() {
        colors.current!.scrollTop = field.current!.scrollTop;
    }

    useLayoutEffect(() => {
        if (isShown && note) field.current!.scrollTop = field.current!.scrollHeight;
    }, [note, isShown]);

    useLayoutEffect(followScroll, [value]);

    return (
        <div className={styles.field}>
            <div ref={colors} className={styles.colors} aria-hidden="true" tabIndex={-1}>
                {value.split('\n').map((line, i) => {
                    const { group, label } = findLabel(line);
                    return <Fragment key={i}>{label && <span data-group={group}>{label}</span>}{line.slice(label.length)}{'\n'}</Fragment>;
                })}
            </div>
            <textarea ref={field} spellCheck={false} value={value} onScroll={followScroll} {...rest} />
        </div>
    );
}
