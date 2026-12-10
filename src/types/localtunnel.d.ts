declare module "localtunnel" {
  interface Tunnel {
    url: string;
    close: () => void;
    on: (event: string, listener: (...args: unknown[]) => void) => void;
  }
  function localtunnel(options: {
    port: number;
    subdomain?: string;
  }): Promise<Tunnel>;
  export = localtunnel;
}
