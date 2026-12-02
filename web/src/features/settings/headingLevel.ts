import { createContext, useContext } from 'react';

/**
 * Level of the panel headings inside a settings section: 3 below the section's h2, 2 on a
 * phone, where the section title is the page's h1.
 */
export const HeadingLevel = createContext<2 | 3>(3);
export const useHeadingLevel = () => useContext(HeadingLevel);
