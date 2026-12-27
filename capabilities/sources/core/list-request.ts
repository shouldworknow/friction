/** Which Sources to list. The times are in the UTC form that saved Records use. */
export type Listing = {
  readonly server?: string;
  readonly offset?: number;
  readonly from: string | undefined;
  readonly to: string | undefined;
};
